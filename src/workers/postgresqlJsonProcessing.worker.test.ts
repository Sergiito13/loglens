import { describe, expect, it, vi } from 'vitest';
import { acceptsLogFilename, LOG_FILE_ACCEPT } from '../core/logs/processing/logFileExtensions';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const line = (fields: Record<string, unknown> = {}) => JSON.stringify({
  timestamp: '2026-12-13 16:00:00.001 UTC',
  session_id: '693f0000.1a',
  line_num: 1,
  error_severity: 'LOG',
  message: 'connection authorized',
  ...fields,
});

describe('PostgreSQL jsonlog processing', () => {
  it('accepts native .json files in addition to the existing log extensions', () => {
    expect(LOG_FILE_ACCEPT).toBe('.log,.txt,.json');
    for (const name of ['postgres.JSON', 'laravel.log', 'backup.TXT']) expect(acceptsLogFilename(name)).toBe(true);
    for (const name of ['postgres.json.gz', 'postgres.csv', 'backup.json.exe']) expect(acceptsLogFilename(name)).toBe(false);
  });

  it('verifies content for .json imports without changing existing text imports', async () => {
    const cloudflare = JSON.stringify({
      RayID: '99aad9fc9a580a44', EdgeStartTimestamp: '2026-12-13T13:15:03.250Z',
      ClientRequestHost: 'example.com', ClientRequestMethod: 'GET', ClientRequestPath: '/', EdgeResponseStatus: 200,
    });
    for (const content of ['[{"timestamp":"2026-12-13","message":"not a log"}]', 'ordinary text', cloudflare]) {
      await expect(processLogFile(new File([content], 'anything.JSON'))).rejects.toThrow('PostgreSQL');
    }
    await expect(processLogFile(new File([cloudflare], 'cloudflare.log'))).resolves.toMatchObject({ format: 'cloudflare-http' });
    await expect(processLogFile(new File([line()], 'postgres.json'))).resolves.toMatchObject({ format: 'postgresql-jsonlog' });
  });

  it('retains the original UTF-8 positions and skips invalid lines across chunks', async () => {
    const first = '\uFEFF' + line({ message: 'Conexión válida 🐘' }) + '\r\n';
    const invalid = '\r\nnot valid\r\n';
    const final = line({ error_severity: 'ERROR', state_code: '23505', message: 'duplicate key' });
    const blob = new File([first, invalid, final], 'postgres.json');
    const visited: [number, number][] = [];
    const result = await processLogFile(blob, { chunkSizeBytes: 11 },
      (number, byte) => visited.push([number, byte]));
    expect(visited).toEqual([[1, 0], [4, new Blob([first, invalid]).size]]);
    expect(result).toMatchObject({
      parsedLines: 2, invalidLines: 1, totalNonEmptyLines: 3,
      levelCounts: { LOG: 1, ERROR: 1 },
      issues: [{ lineNumber: 3 }],
    });
    expect(result.entries[1].metadata.sqlState).toBe('23505');
    expect(result.temporal).toBeUndefined();
  });

  it('supports cancellation during the scan', async () => {
    const controller = new AbortController();
    const file = new File([(line() + '\n').repeat(70)], 'postgres.json');
    await expect(processLogFile(file, {
      signal: controller.signal, chunkSizeBytes: 53,
      onProgress: (progress) => { if (progress.bytesRead > 0) controller.abort(); },
    })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('processes the whole file in the worker while keeping only a bounded preview', async () => {
    const count = 150_000;
    const filler = line() + '\n';
    const statement = 'SELECT 1;\n-- ' + 'café '.repeat(4000);
    const large = line({ statement }) + '\n';
    const late = line({ error_severity: 'ERROR', state_code: '23505', message: 'duplicate key at EOF' });
    const file = new File([filler, large, filler.repeat(count - 2), 'x'.repeat(12_000), '\n', late], 'postgresql-17.json');
    const send = vi.spyOn(file, 'slice');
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
          format: 'postgresql-jsonlog', totalNonEmptyLines: count + 2,
          parsedLines: count + 1, invalidLines: 1,
          levelCounts: { LOG: count, ERROR: 1 }, truncatedEntries: true,
          issues: [{ lineNumber: count + 1 }],
        },
      });
      if (response.type !== 'completed') throw new Error('Expected completed import');
      expect(response.result.entries).toHaveLength(25);
      expect(response.result.entries[1].metadata.previewTruncated).toBe(true);
      expect(response.result.entries[1].raw.length).toBe(4096);
      expect(response.result.entries[1].metadata.statement).toBe(statement.slice(0, 4096));
      expect(response.result.issues[0].raw.length).toBe(4096);
      expect(send.mock.calls.length).toBeGreaterThan(10);
      expect(send.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);
});
