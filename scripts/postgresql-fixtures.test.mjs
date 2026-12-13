import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { POSTGRESQL_ERROR_FILTER } from '../src/core/editor/adapters/postgresqlJson.adapter';
import { processLogFile } from '../src/core/logs/processing/processLogFile';

const folder = process.env.LOGLENS_POSTGRESQL_FIXTURES;
const fixtures = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).logs : [];

function assertSummary(result, fixture) {
  const errors = (fixture.levels.ERROR ?? 0) + (fixture.levels.FATAL ?? 0);
  expect(result).toMatchObject({
    format: 'postgresql-jsonlog', parsedLines: fixture.events,
    totalNonEmptyLines: fixture.events + fixture.invalid, invalidLines: fixture.invalid,
    levelCounts: fixture.levels,
    postgresqlDashboard: { errors, warnings: fixture.levels.WARNING, timedStatements: fixture.timedStatements },
  });
  expect(result.entries.length).toBeLessThanOrEqual(25);
  const dashboard = result.postgresqlDashboard;
  expect(dashboard.slowest[0]).toMatchObject({ line: fixture.slowestLine, durationMs: 4321.789 });
  expect(dashboard.sqlStates.groups.some(({ name }) => name === '23505')).toBe(true);
  expect(dashboard.trends[0].buckets.length).toBeLessThanOrEqual(64);
  expect(dashboard.trends[0].buckets.reduce((sum, item) => sum + item.errors, 0)).toBe(errors);
}

async function asFile(fixture) {
  const blob = await openAsBlob(join(folder, fixture.name));
  expect(blob.size).toBe(fixture.bytes);
  // Keep the disk-backed Blob; the worker reads slices, not a fully materialized File.
  return Object.assign(blob, { name: fixture.name });
}

describe.skipIf(!folder)('PostgreSQL disk-fixture validation', () => {
  it('imports small LF and medium BOM/CRLF fixtures as PostgreSQL JSON', async () => {
    expect(fixtures.map((item) => item.events)).toEqual([200, 15_000, 1_000_000]);
    for (const fixture of fixtures.slice(0, -1)) {
      assertSummary(await processLogFile(await asFile(fixture), { maxStoredEntries: 25 }), fixture);
    }
  });

  it('processes a million events and finds the original final SQL line via the workers', async () => {
    const fixture = fixtures.at(-1);
    const file = await asFile(fixture);
    const worker = { postMessage() {} };
    vi.stubGlobal('self', worker);
    try {
      await import('../src/workers/logProcessing.worker');
      const started = performance.now();
      const completed = await new Promise((resolve) => {
        worker.postMessage = (message) => { if (message.type !== 'progress') resolve(message); };
        worker.onmessage({ data: { type: 'start', file, options: { maxStoredEntries: 25 } } });
      });
      expect(completed.type).toBe('completed');
      assertSummary(completed.result, fixture);
      const importSeconds = (performance.now() - started) / 1000;

      let response;
      const editor = { postMessage(message) { if (message.type !== 'progress') response = message; } };
      vi.stubGlobal('self', editor);
      await import('../src/workers/logEditor.worker');
      await editor.onmessage({ data: { type: 'open', file, formatId: 'postgresql-jsonlog', problem: null } });
      expect(response).toMatchObject({ type: 'ready', lineCount: fixture.lines });
      await editor.onmessage({ data: {
        type: 'page', id: 1, offset: 0, focusLine: fixture.anchor,
        query: { mode: 'all', text: fixture.probe, filters: { level: POSTGRESQL_ERROR_FILTER, sqlState: '23505' } },
      } });
      expect(response).toMatchObject({
        type: 'page',
        page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: fixture.anchor }),
        }]) },
      });
      console.info(fixture.name, fixture.lines, 'lines; import:', importSeconds.toFixed(2), 's; EOF error:', fixture.anchor);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 180_000);
});
