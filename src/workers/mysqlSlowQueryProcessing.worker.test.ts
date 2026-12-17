import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { parseMysqlSlowQueryText } from '../core/logs/parsers/mysqlSlowQuery.parser';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const time = '# Time: 2026-12-17T10:00:31.123456Z';
const user = '# User@Host: app[app] @ localhost [::1]  Id:    42';
const metrics = '# Query_time: 1.234567  Lock_time: 0.000002 Rows_sent: 2  Rows_examined: 4242';
const timestamp = 'SET timestamp=1797501630;';
const native = (sql = 'SELECT 1;') => [time, user, metrics, timestamp, sql].join('\n');
const eol = (text: string) => text.replaceAll('\n', '\r\n');
const banner = [
  '/usr/sbin/mysqld, Version: 8.4.0 (MySQL Community Server - GPL). started with:',
  'Tcp port: 3306  Unix socket: /tmp/mysql.sock',
  'Time                 Id Command    Argument',
].join('\n') + '\n';

describe('MySQL slow-query import', () => {
  it('keeps multiline SQL and exact UTF-8 byte and physical line anchors across chunk boundaries', async () => {
    const first = '\uFEFF' + eol(banner + native("SELECT 'café 🌋',\n\n  2;") + '\n\n');
    const second = native('# administrator command: Quit;');
    const source = first + second;
    const visited: [number, number, string | undefined][] = [];
    const result = await processLogFile(new File([source], 'slow.log'), { chunkSizeBytes: 3 },
      (line, byte, format) => visited.push([line, byte, format]));
    expect(visited).toEqual([[4, new Blob(['\uFEFF' + eol(banner)]).size, 'mysql-slow-query'],
      [12, new Blob([first]).size, 'mysql-slow-query']]);
    expect(result.entries).toEqual(parseMysqlSlowQueryText(source).entries);
    expect(result).toMatchObject({
      totalNonEmptyLines: 14, parsedLines: 11, invalidLines: 0, levelCounts: { SLOW: 2 },
      mysqlSlowQuery: { events: 2, statements: 1, administrativeCommands: 1, bannerLines: 3 },
      truncatedEntries: false,
    });
  });

  it('counts all damaged physical lines and resumes without retaining unbounded errors', async () => {
    const corrupt = native('SELECT\n' + 'x'.repeat(12_000)).replace(metrics, '# Query_time: broken');
    const file = new File([native(), '\n', corrupt, '\n', native('SELECT 9;')], 'slow.txt');
    const result = await processLogFile(file, { maxStoredIssues: 1, maxStoredEntries: 1 });
    expect(result).toMatchObject({
      parsedLines: 10, invalidLines: 6, truncatedIssues: true, truncatedEntries: true,
      mysqlSlowQuery: { events: 2, statements: 2, administrativeCommands: 0 },
      issues: [{ lineNumber: 6 }],
    });
    expect(result.entries).toHaveLength(1);
    expect(result.issues).toHaveLength(1);
  });

  it('recognizes a FILE export whose first SQL line passes the byte sample and clips only the preview', async () => {
    const file = new File([native("SELECT '" + 'x'.repeat(100_000) + "';")], 'slow.log');
    const result = await processLogFile(file, { chunkSizeBytes: 1024 });
    expect(result).toMatchObject({
      parsedLines: 5, invalidLines: 0, truncatedEntries: false,
      entries: [{ metadata: { previewTruncated: true, queryTimeUs: 1234567, endLineNumber: 5 } }],
    });
    expect(result.entries[0].raw).toHaveLength(4096);
    expect(result.entries[0].message).toHaveLength(4096);
  });

  it('separates a restart banner and an incomplete final statement from valid counts', async () => {
    const source = banner + native() + '\n' + banner + native('SELECT 2;') + '\n' + native('SELECT');
    const progress: string[] = [];
    const result = await processLogFile(new Blob([source]), {
      chunkSizeBytes: 23, onProgress: (item) => { progress.push(item.stage); },
    });
    expect(result).toMatchObject({
      totalNonEmptyLines: 21, parsedLines: 10, invalidLines: 5, mysqlSlowQuery: { events: 2, bannerLines: 6 },
    });
    expect(progress[0]).toBe('detecting');
    expect(progress.at(-1)).toBe('completed');
    expect(progress).toContain('parsing');
  });

  it('allows cancellation and keeps .err reserved for MySQL error logs', async () => {
    await expect(processLogFile(new File([native()], 'slow.err'))).rejects.toThrow('El archivo .err');
    const controller = new AbortController();
    await expect(processLogFile(new Blob([(native() + '\n').repeat(70)]), {
      signal: controller.signal, chunkSizeBytes: 31,
      onProgress: ({ bytesRead }) => { if (bytesRead > 50) controller.abort(); },
    })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('uses the real worker message handler and bounds reads and previews for 30,001 events', async () => {
    const count = 30_000;
    const file = new File([(native() + '\n').repeat(count), native('SELECT LAST_EVENT;')], 'slow.log');
    const reads = vi.spyOn(file, 'slice');
    let complete!: (result: WorkerResponse) => void;
    const outcome = new Promise<WorkerResponse>((resolve) => { complete = resolve; });
    const scope = {
      onmessage: undefined as ((event: { data: WorkerRequest }) => void) | undefined,
      postMessage(response: WorkerResponse) { if (response.type !== 'progress') complete(structuredClone(response)); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('./logProcessing.worker');
      scope.onmessage!({ data: { type: 'start', file, options: { maxStoredEntries: 500 } } });
      const response = await outcome;
      expect(response).toMatchObject({
        type: 'completed',
        result: {
          parsedLines: 5 * (count + 1), invalidLines: 0, truncatedEntries: true,
          mysqlSlowQuery: { events: count + 1, statements: count + 1 },
        },
      });
      if (response.type !== 'completed') throw new Error('Expected completed import');
      expect(response.result.entries).toHaveLength(25);
      expect(reads.mock.calls.length).toBeGreaterThan(10);
      expect(reads.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);
});
