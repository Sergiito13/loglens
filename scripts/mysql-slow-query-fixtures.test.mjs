import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../src/core/logs/processing/processLogFile';

const folder = process.env.LOGLENS_MYSQL_SLOW_FIXTURES;
const manifest = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) : null;

async function getBlob(fixture) {
  const blob = await openAsBlob(join(folder, fixture.name));
  expect(blob.size).toBe(fixture.bytes);
  const tail = await blob.slice(fixture.lastByte).text();
  expect(tail).toContain(fixture.probe);
  expect(tail.startsWith('# Time:')).toBe(true);
  return Object.assign(blob, { name: fixture.name });
}

function assertResult(result, f) {
  expect(result).toMatchObject({
    format: 'mysql-slow-query',
    totalNonEmptyLines: f.parsedLines + f.invalidLines + f.bannerLines,
    parsedLines: f.parsedLines, invalidLines: f.invalidLines,
    mysqlSlowQuery: { events: f.events, statements: f.statements, administrativeCommands: f.admins, bannerLines: f.bannerLines },
    mysqlSlowQueryDashboard: {
      statements: f.statements, totalUs: f.totalUs, rowsExamined: f.rowsExamined,
      maxUs: 12345678, maxLineNumber: f.lastLine,
    },
  });
  expect(result.entries).toHaveLength(25);
  expect(result.issues).toHaveLength(f.invalidLines);
  expect(result.mysqlSlowQueryDashboard.ranking[0].fingerprint).toContain('FROM invoices');
  expect(result.mysqlSlowQueryDashboard.ungroupableStatements).toBe(1);
  expect(result.mysqlSlowQueryDashboard.groupedStatements + result.mysqlSlowQueryDashboard.ungroupableStatements).toBe(f.statements);
}

describe.skipIf(!manifest)('MySQL slow-query exported files', () => {
  it('handles LF, CRLF and BOM and measures byte anchors independently of chunk boundaries', async () => {
    expect(manifest.synthetic).toBe(true);
    expect(manifest.logs.map(({ events }) => events)).toEqual([200, 15_000, 1_000_000]);
    for (const f of manifest.logs.slice(0, -1)) {
      let last;
      const result = await processLogFile(await getBlob(f), { chunkSizeBytes: 4093 }, (line, byte) => { last = { line, byte }; });
      assertResult(result, f);
      expect(last).toEqual({ line: f.lastLine, byte: f.lastByte });
    }
  }, 30_000);

  it('imports one million events and finds and inspects the final SQL through both worker protocols', async () => {
    const f = manifest.logs.at(-1);
    const file = await getBlob(f);
    const reads = vi.spyOn(file, 'slice');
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
      assertResult(response.result, f);
      const imported = performance.now();
      expect(reads.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);

      let received;
      const editor = { postMessage(message) { if (message.type !== 'progress') received = message; } };
      vi.stubGlobal('self', editor);
      await import('../src/workers/logEditor.worker');
      await editor.onmessage({ data: { type: 'open', file, formatId: 'mysql-slow-query', problem: null } });
      expect(received).toMatchObject({ type: 'ready', lineCount: f.physicalLines });
      await editor.onmessage({ data: {
        type: 'page', id: 1, offset: 0, focusLine: f.lastLine,
        query: { mode: 'all', text: f.probe, filters: { threadId: '99', minQueryMs: '12345.678' } },
      } });
      expect(received).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: f.lastLine, truncated: false }),
        }]) },
      });
      await editor.onmessage({ data: { type: 'mysqlRecord', id: 2, line: f.lastLine } });
      expect(received).toMatchObject({ type: 'mysqlRecord', id: 2, record: {
        lineNumber: f.lastLine, message: expect.stringContaining(f.probe), metadata: { queryTimeUs: 12345678 },
      } });
      console.info(f.name, f.bytes, 'bytes;', f.physicalLines, 'physical lines; import',
        ((imported - started) / 1000).toFixed(2), 's; editor', ((performance.now() - imported) / 1000).toFixed(2),
        's; final event at line', f.lastLine);
    } finally { vi.unstubAllGlobals(); }
  }, 180_000);
});
