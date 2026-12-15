import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../src/core/logs/processing/processLogFile';
import { SYSTEMD_JOURNAL_FORMAT } from '../src/core/logs/parsers/systemdJournalJson.parser';
import { SYSTEMD_JOURNAL_ERROR_FILTER } from '../src/core/editor/adapters/systemdJournalJson.adapter';

const folder = process.env.LOGLENS_SYSTEMD_FIXTURES;
const manifest = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) : null;

function assertSummary(result, fixture) {
  const errors = fixture.levels.error + fixture.levels.crit;
  const warnings = fixture.levels.warn;
  expect(result).toMatchObject({
    format: SYSTEMD_JOURNAL_FORMAT,
    parsedLines: fixture.events,
    totalNonEmptyLines: fixture.events + 2,
    invalidLines: 2,
    levelCounts: fixture.levels,
    systemdJournalDashboard: { errors, warnings, unknown: fixture.levels.unknown },
  });
  expect(result.entries).toHaveLength(25);
  expect(result.issues.map(({ lineNumber }) => lineNumber)).toEqual([72, fixture.anchor - 1]);
  const dashboard = result.systemdJournalDashboard;
  expect(dashboard.recentErrors[0]).toMatchObject({ line: fixture.anchor, service: fixture.service, message: fixture.probe });
  for (const rank of [dashboard.services, dashboard.boots]) {
    expect(rank.omittedEvents).toBe(0);
    expect(rank.ungroupedEvents).toBe(0);
    expect(rank.groups.reduce((n, group) => n + group.events, 0)).toBe(fixture.events);
    expect(rank.groups.reduce((n, group) => n + group.errors, 0)).toBe(errors);
    expect(rank.groups.reduce((n, group) => n + group.warnings, 0)).toBe(warnings);
  }
  expect(dashboard.trend.buckets.length).toBeLessThanOrEqual(64);
  expect(dashboard.trend.buckets.reduce((n, bucket) => n + bucket.errors + bucket.warnings, 0)).toBe(errors + warnings);
}

async function asFile(fixture) {
  const blob = await openAsBlob(join(folder, fixture.name));
  expect(blob.size).toBe(fixture.bytes);
  const final = await blob.slice(fixture.offset).text();
  expect(final).not.toMatch(/[\r\n]/u);
  expect(JSON.parse(final)).toMatchObject({ MESSAGE: fixture.probe, _BOOT_ID: fixture.boot, PRIORITY: '2' });
  expect(await blob.slice(fixture.offset - 1, fixture.offset).text()).toBe('\n');
  return Object.assign(blob, { name: fixture.name });
}

describe.skipIf(!manifest)('systemd Journal files from disk', () => {
  it('imports small LF and medium BOM/CRLF fixtures without losing positions', async () => {
    expect(manifest.synthetic).toBe(true);
    expect(manifest.logs.map(({ events }) => events)).toEqual([200, 15_000, 1_000_000]);
    for (const fixture of manifest.logs.slice(0, -1)) {
      let lastAnchor;
      const result = await processLogFile(await asFile(fixture), { chunkSizeBytes: 4093 },
        (line, byte) => { lastAnchor = { line, byte }; });
      assertSummary(result, fixture);
      expect(lastAnchor).toEqual({ line: fixture.anchor, byte: fixture.offset });
    }
  }, 30_000);

  it('imports a million events in the worker and opens the last error with service and boot filters', async () => {
    const fixture = manifest.logs.at(-1);
    expect(fixture.anchor).toBe(1_000_003);
    const file = await asFile(fixture);
    const slice = vi.spyOn(file, 'slice');
    let complete;
    const outcome = new Promise((resolve) => { complete = resolve; });
    const worker = { postMessage(message) { if (message.type !== 'progress') complete(structuredClone(message)); } };
    vi.stubGlobal('self', worker);
    try {
      await import('../src/workers/logProcessing.worker');
      const started = performance.now();
      worker.onmessage({ data: { type: 'start', file } });
      const response = await outcome;
      expect(response.type).toBe('completed');
      assertSummary(response.result, fixture);
      const imported = performance.now();
      expect(slice.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);

      let received;
      const editor = { postMessage(message) { if (message.type !== 'progress') received = message; } };
      vi.stubGlobal('self', editor);
      await import('../src/workers/logEditor.worker');
      await editor.onmessage({ data: { type: 'open', file, formatId: SYSTEMD_JOURNAL_FORMAT, problem: null } });
      expect(received).toMatchObject({ type: 'ready', lineCount: fixture.lines });
      await editor.onmessage({ data: {
        type: 'page', id: 1, offset: 0, focusLine: fixture.anchor,
        query: { mode: 'all', text: fixture.probe, filters: {
          level: SYSTEMD_JOURNAL_ERROR_FILTER, service: fixture.service, bootId: fixture.boot,
        } },
      } });
      expect(received).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: fixture.anchor, truncated: false, text: expect.stringContaining(fixture.probe) }),
        }]) },
      });
      console.info(fixture.name, fixture.bytes, 'bytes;', fixture.lines, 'líneas; importación:',
        ((imported - started) / 1000).toFixed(2), 's; editor y filtros:',
        ((performance.now() - imported) / 1000).toFixed(2), 's; última línea:', fixture.anchor);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 180_000);
});
