import { describe, expect, it, vi } from 'vitest';

import { acceptsLogFilename, LOG_FILE_ACCEPT } from '../core/logs/processing/logFileExtensions';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const native = (message = 'InnoDB initialization has started.') =>
  '2026-12-13T20:50:18.390807Z 1 [System] [MY-013576] [InnoDB] ' + message;
const final = '2026-12-13T20:51:18.390807Z 0 [Error] [MY-010119] [Server] Aborting';
const postgres = '{"timestamp":"2026-12-13 20:50:18.390 UTC","session_id":"675e.2","line_num":1,"error_severity":"ERROR","message":"connection refused"}';

describe('MySQL error log import', () => {
  it('accepts .err in the picker but requires recognizable MySQL text', async () => {
    expect(LOG_FILE_ACCEPT.split(',')).toContain('.err');
    expect(acceptsLogFilename('MYSQL.ERR')).toBe(true);
    expect(acceptsLogFilename('mysql.err.gz')).toBe(false);
    for (const content of ['ordinary text', postgres, '']) {
      await expect(processLogFile(new File([content], 'backup.ERR'))).rejects.toThrow('MySQL');
    }
    for (const name of ['mysql.err', 'mysql.log', 'mysql.txt']) {
      await expect(processLogFile(new File([native()], name))).resolves.toMatchObject({ format: 'mysql-error' });
    }
  });

  it('preserves physical lines and UTF-8 byte positions across small chunks', async () => {
    const start = '\uFEFF' + native('conexión válida 🐬') + '\r\n' + '\r\n' + 'not a native entry\r\n';
    const file = new File([start, final], 'mysql.err');
    const visited: [number, number][] = [];
    const result = await processLogFile(file, { chunkSizeBytes: 5 }, (line, byte) => visited.push([line, byte]));
    expect(visited).toEqual([[1, 0], [4, new Blob([start]).size]]);
    expect(result).toMatchObject({
      format: 'mysql-error', totalNonEmptyLines: 3, parsedLines: 2, invalidLines: 1,
      levelCounts: { System: 1, Error: 1 },
      issues: [{ lineNumber: 3 }],
    });
    expect(result.entries[0].message).toBe('conexión válida 🐬');
    expect(result.entries[1].metadata.errorCode).toBe('MY-010119');
  });

  it('supports cancellation during the scan', async () => {
    const controller = new AbortController();
    await expect(processLogFile(new File([(native() + '\n').repeat(70)], 'mysql.err'), {
      signal: controller.signal, chunkSizeBytes: 53,
      onProgress: ({ bytesRead }) => { if (bytesRead > 0) controller.abort(); },
    })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('counts a late error in the actual worker without returning the full file', async () => {
    const count = 150_000;
    const filler = native() + '\n';
    const large = native('x'.repeat(12_000)) + '\n';
    const malformed = 'x'.repeat(12_000) + '\n';
    const file = new File([filler, large, filler.repeat(count - 2), malformed, final], 'mysql.err');
    const reads = vi.spyOn(file, 'slice');
    let complete!: (result: WorkerResponse) => void;
    const outcome = new Promise<WorkerResponse>((resolve) => { complete = resolve; });
    const scope = {
      onmessage: undefined as ((event: { data: WorkerRequest }) => void) | undefined,
      postMessage(response: WorkerResponse) {
        if (response.type !== 'progress') complete(structuredClone(response));
      },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('./logProcessing.worker');
      scope.onmessage!({ data: { type: 'start', file, options: { maxStoredIssues: 1 } } });
      const response = await outcome;
      expect(response).toMatchObject({
        type: 'completed',
        result: {
          format: 'mysql-error', totalNonEmptyLines: count + 2, parsedLines: count + 1,
          invalidLines: 1, levelCounts: { System: count, Error: 1 },
          truncatedEntries: true, issues: [{ lineNumber: count + 1 }],
        },
      });
      if (response.type !== 'completed') throw new Error('Expected completed import');
      expect(response.result.entries).toHaveLength(25);
      expect(response.result.entries[1].metadata.previewTruncated).toBe(true);
      expect(response.result.entries[1].raw.length).toBe(4096);
      expect(response.result.issues[0].raw.length).toBe(4096);
      expect(reads.mock.calls.length).toBeGreaterThan(10);
      expect(reads.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);
});
