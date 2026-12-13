import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../src/core/logs/processing/processLogFile';

const folder = process.env.LOGLENS_MYSQL_FIXTURES;
const fixtures = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).logs : [];

function assertSummary(result, fixture) {
  expect(result).toMatchObject({
    format: 'mysql-error', parsedLines: fixture.events,
    totalNonEmptyLines: fixture.events + fixture.invalid, invalidLines: fixture.invalid,
    levelCounts: fixture.levels,
    mysqlErrorDashboard: { errors: fixture.levels.Error, warnings: fixture.levels.Warning },
  });
  expect(result.entries.length).toBeLessThanOrEqual(25);
  const dashboard = result.mysqlErrorDashboard;
  expect(dashboard.recentErrors[0]).toMatchObject({ line: fixture.anchor, code: 'MY-010119' });
  expect(dashboard.recentErrors[0].message).toContain(fixture.probe);
  expect(dashboard.trend.buckets.length).toBeLessThanOrEqual(64);
  expect(dashboard.trend.buckets.reduce((sum, item) => sum + item.errors, 0)).toBe(fixture.levels.Error);
  expect(dashboard.trend.buckets.reduce((sum, item) => sum + item.warnings, 0)).toBe(fixture.levels.Warning);
  expect(dashboard.codes.groups.reduce((sum, group) => sum + group.count, 0)).toBe(fixture.levels.Error);
}

async function asFile(fixture) {
  const blob = await openAsBlob(join(folder, fixture.name));
  expect(blob.size).toBe(fixture.bytes);
  return Object.assign(blob, { name: fixture.name });
}

describe.skipIf(!folder)('MySQL disk-fixture validation', () => {
  it('imports small LF and medium BOM/CRLF fixtures as MySQL', async () => {
    expect(fixtures.map((item) => item.events)).toEqual([200, 15_000, 1_000_000]);
    for (const fixture of fixtures.slice(0, -1)) {
      assertSummary(await processLogFile(await asFile(fixture)), fixture);
    }
  });

  it('processes a million events and finds the original final error via the workers', async () => {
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
      const importSeconds = (performance.now() - started) / 1000;

      let response;
      const editor = { postMessage(message) { if (message.type !== 'progress') response = message; } };
      vi.stubGlobal('self', editor);
      await import('../src/workers/logEditor.worker');
      await editor.onmessage({ data: { type: 'open', file, formatId: 'mysql-error', problem: null } });
      expect(response).toMatchObject({ type: 'ready', lineCount: fixture.lines });
      await editor.onmessage({ data: {
        type: 'page', id: 1, offset: 0, focusLine: fixture.anchor,
        query: { mode: 'all', text: fixture.probe, filters: { level: 'Error', errorCode: 'MY-010119' } },
      } });
      expect(response).toMatchObject({
        type: 'page', page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: fixture.anchor, text: expect.stringContaining(fixture.probe) }),
        }]) },
      });
      console.info(fixture.name, fixture.lines, 'lines; import:', importSeconds.toFixed(2), 's; EOF error:', fixture.anchor);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 180_000);
});
