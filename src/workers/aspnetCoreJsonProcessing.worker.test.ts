import { describe, expect, it, vi } from 'vitest';
import { ASPNET_CORE_JSON_FORMAT } from '../core/logs/parsers/aspnetCoreJson.parser';
import nativeFixture from '../core/logs/parsers/fixtures/aspnet-core-native.jsonl?raw';
import { acceptsLogFilename, LOG_FILE_ACCEPT } from '../core/logs/processing/logFileExtensions';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const native = (fields: Record<string, unknown> = {}) => JSON.stringify({
  EventId: 2001,
  LogLevel: 'Information',
  Category: 'LogLens.Demo.Checkout',
  Message: 'Petición recibida',
  ...fields,
});

describe('ASP.NET Core JSON Console file processing', () => {
  it('accepts native NDJSON in addition to the generic text extensions', async () => {
    expect(LOG_FILE_ACCEPT.split(',')).toEqual(expect.arrayContaining(['.jsonl', '.ndjson']));
    for (const name of ['app.LOG', 'app.txt', 'app.JSONL', 'app.ndjson']) {
      expect(acceptsLogFilename(name)).toBe(true);
      await expect(processLogFile(new File([nativeFixture], name))).resolves.toMatchObject({
        format: ASPNET_CORE_JSON_FORMAT, parsedLines: 6, invalidLines: 0, temporal: undefined,
        levelCounts: { Information: 2, Warning: 2, Error: 2 },
      });
    }
    for (const name of ['app.jsonl.gz', 'app.ndjson.exe', 'app.zip']) {
      expect(acceptsLogFilename(name)).toBe(false);
    }
  });

  it('verifies content for .jsonl/.ndjson and preserves the PostgreSQL .json rule', async () => {
    const cloudflare = JSON.stringify({
      RayID: '99aad9fc9a580a44',
      EdgeStartTimestamp: '2026-12-13T13:15:03.250Z',
      ClientRequestHost: 'example.com',
      ClientRequestMethod: 'GET',
      ClientRequestPath: '/',
      EdgeResponseStatus: 200,
    });
    for (const content of ['[{}]', '{"level":"error","message":"generic"}', cloudflare]) {
      await expect(processLogFile(new File([content], 'anything.ndjson'))).rejects.toThrow('ASP.NET Core');
      await expect(processLogFile(new File([content], 'anything.jsonl'))).rejects.toThrow('ASP.NET Core');
    }
    await expect(processLogFile(new File([cloudflare], 'cloudflare.log'))).resolves
      .toMatchObject({ format: 'cloudflare-http' });
    await expect(processLogFile(new File([native()], 'app.JSON'))).rejects.toThrow('PostgreSQL');
  });

  it('keeps original UTF-8 positions and counts malformed records over byte boundaries', async () => {
    const first = '\uFEFF' + native({ Message: 'Petición del cliente 🐦' }) + '\r\n';
    const invalid = '\r\n{"invalid":\r\n';
    const final = native({
      EventId: 2002, LogLevel: 'Error', Exception: 'System.Exception: demo\r\n   at App.Main()',
    });
    const blob = new File([first, invalid, final], 'app.jsonl');
    const visited: [number, number][] = [];
    const result = await processLogFile(blob, { chunkSizeBytes: 11 },
      (number, byte) => visited.push([number, byte]));
    expect(visited).toEqual([[1, 0], [4, new Blob([first, invalid]).size]]);
    expect(result).toMatchObject({
      parsedLines: 2, invalidLines: 1, totalNonEmptyLines: 3,
      levelCounts: { Information: 1, Error: 1 }, issues: [{ lineNumber: 3 }],
    });
    expect(result.entries[0].message).toBe('Petición del cliente 🐦');
    expect(result.entries[1].metadata.exception).toContain('\r\n   at App.Main()');
    expect(result.entries.every((entry) => entry.timestamp === null)).toBe(true);
  });

  it('supports cancellation during the scan', async () => {
    const controller = new AbortController();
    const file = new File([(native() + '\n').repeat(70)], 'app.log');
    await expect(processLogFile(file, {
      signal: controller.signal, chunkSizeBytes: 53,
      onProgress: (progress) => { if (progress.bytesRead > 0) controller.abort(); },
    })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('respects a caller-owned preview limit without losing whole-file totals', async () => {
    const file = new File([(native() + '\n').repeat(40)], 'app.ndjson');
    for (const limit of [0, 3]) {
      const result = await processLogFile(file, { maxStoredEntries: limit });
      expect(result.entries).toHaveLength(limit);
      expect(result).toMatchObject({ parsedLines: 40, truncatedEntries: true });
    }
  });

  it('processes 150,001 valid records in the worker and keeps only 25 short previews', async () => {
    const count = 150_000;
    const filler = native() + '\n';
    const exception = 'System.Exception\n' + 'mensaje largo '.repeat(2000);
    const large = native({ EventId: 9901, LogLevel: 'Error', Exception: exception }) + '\n';
    const last = native({ EventId: 9902, LogLevel: 'Error', Message: 'LOGLENS_ASPNET_EOF_PROBE' });
    const file = new File([filler, large, filler.repeat(count - 2), 'x'.repeat(12_000), '\n', last], 'app.ndjson');
    const slice = vi.spyOn(file, 'slice');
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
          format: ASPNET_CORE_JSON_FORMAT, totalNonEmptyLines: count + 2,
          parsedLines: count + 1, invalidLines: 1,
          levelCounts: { Information: count - 1, Error: 2 }, truncatedEntries: true,
          issues: [{ lineNumber: count + 1 }],
        },
      });
      if (response.type !== 'completed') throw new Error('Expected completed import');
      expect(response.result.entries).toHaveLength(25);
      expect(response.result.entries[1].metadata.previewTruncated).toBe(true);
      expect(response.result.entries[1].raw.length).toBe(4096);
      expect(response.result.entries[1].metadata.exception).toBe(exception.slice(0, 4096));
      expect(response.result.issues[0].raw.length).toBe(4096);
      expect(slice.mock.calls.length).toBeGreaterThan(10);
      expect(slice.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);
});
