import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../src/core/logs/processing/processLogFile';
import { ASPNET_CORE_ERROR_FILTER } from '../src/core/editor/adapters/aspnetCoreJson.adapter';

const folder = process.env.LOGLENS_ASPNET_CORE_FIXTURES;
const fixtures = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).logs : [];

function assertSummary(result, fixture) {
  const errors = fixture.levels.Error + fixture.levels.Critical;
  const warnings = fixture.levels.Warning;
  expect(result).toMatchObject({
    format: 'aspnet-core-json',
    parsedLines: fixture.events,
    totalNonEmptyLines: fixture.events + fixture.invalid,
    invalidLines: fixture.invalid,
    levelCounts: fixture.levels,
    aspnetCoreDashboard: { errors, warnings, exceptions: fixture.exceptions, withoutComparableDate: fixture.undated },
  });
  expect(result.entries).toHaveLength(25);
  const dashboard = result.aspnetCoreDashboard;
  expect(dashboard.recentErrors[0]).toMatchObject({ line: fixture.anchor, level: 'Critical', eventId: -19, message: fixture.probe });
  expect(dashboard.eventIds.groups.reduce((n, group) => n + group.count, 0)).toBe(errors);
  expect(dashboard.trend.buckets.length).toBeLessThanOrEqual(64);
  expect(dashboard.trend.buckets.reduce((n, bucket) => n + bucket.errors + bucket.warnings, 0))
    .toBe(errors + warnings - fixture.undated);
}

async function asFile(fixture) {
  const blob = await openAsBlob(join(folder, fixture.name));
  expect(blob.size).toBe(fixture.bytes);
  const final = await blob.slice(fixture.offset).text();
  expect(final).not.toMatch(/[\r\n]/u);
  expect(JSON.parse(final)).toMatchObject({ Message: fixture.probe, EventId: -19 });
  expect(await blob.slice(fixture.offset - 1, fixture.offset).text()).toBe('\n');
  return Object.assign(blob, { name: fixture.name });
}

describe.skipIf(!folder)('ASP.NET Core disk fixtures', () => {
  it('imports 200 LF and 15,000 BOM/CRLF events, including the final unterminated record', async () => {
    expect(fixtures.map((item) => item.events)).toEqual([200, 15_000, 1_000_000]);
    for (const fixture of fixtures.slice(0, -1)) {
      let lastAnchor;
      const result = await processLogFile(await asFile(fixture), { chunkSizeBytes: 4093 },
        (line, byte) => { lastAnchor = { line, byte }; });
      assertSummary(result, fixture);
      expect(lastAnchor).toEqual({ line: fixture.anchor, byte: fixture.offset });
    }
  });

  it('imports a million events in the worker and opens the last error with exact filters', async () => {
    const fixture = fixtures.at(-1);
    const file = await asFile(fixture);
    const worker = { postMessage() {} };
    vi.stubGlobal('self', worker);
    try {
      await import('../src/workers/logProcessing.worker');
      const started = performance.now();
      const completed = await new Promise((resolve) => {
        worker.postMessage = (message) => { if (message.type !== 'progress') resolve(message); };
        worker.onmessage({ data: { type: 'start', file } });
      });
      expect(completed.type).toBe('completed');
      assertSummary(completed.result, fixture);
      const imported = performance.now();

      let response;
      const editor = { postMessage(message) { if (message.type !== 'progress') response = message; } };
      vi.stubGlobal('self', editor);
      await import('../src/workers/logEditor.worker');
      await editor.onmessage({ data: { type: 'open', file, formatId: 'aspnet-core-json', problem: null } });
      expect(response).toMatchObject({ type: 'ready', lineCount: fixture.lines });
      await editor.onmessage({ data: {
        type: 'page', id: 1, offset: 0, focusLine: fixture.anchor,
        query: { mode: 'all', text: fixture.probe,
          filters: { level: ASPNET_CORE_ERROR_FILTER, category: 'Demo.Workers.Finalizer', eventId: '-19', exception: 'with' } },
      } });
      expect(response).toMatchObject({ type: 'page', page: { totalItems: 1, blocks: expect.arrayContaining([{
        kind: 'line', row: expect.objectContaining({ number: fixture.anchor, truncated: false, text: expect.stringContaining(fixture.probe) }),
      }]) } });
      console.info(fixture.name, fixture.lines, 'líneas; importación:', ((imported - started) / 1000).toFixed(2),
        's; editor y filtro:', ((performance.now() - imported) / 1000).toFixed(2), 's; última línea:', fixture.anchor);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 180_000);
});
