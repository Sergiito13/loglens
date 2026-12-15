import { describe, expect, it, vi } from 'vitest';
import { SYSTEMD_JOURNAL_FORMAT } from '../core/logs/parsers/systemdJournalJson.parser';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const native = (fields: Record<string, unknown> = {}) => JSON.stringify({
  __CURSOR: 's=418b3e6540e64fa6998a02c92bf45838;i=42;b=29ff28dbaa864c38afa6bf7d4f4ceef7',
  __REALTIME_TIMESTAMP: '1797336000123456',
  __MONOTONIC_TIMESTAMP: '87735',
  _BOOT_ID: '29ff28dbaa864c38afa6bf7d4f4ceef7',
  _SYSTEMD_UNIT: 'backup.service',
  PRIORITY: '6',
  MESSAGE: 'Copia terminada',
  ...fields,
});

describe('systemd Journal JSON import', () => {
  it('preserves UTF-8 byte offsets and original lines with BOM, CRLF and no trailing newline', async () => {
    const prefix = '\uFEFF' + native({ MESSAGE: 'Copia ñ ✓ 🌋' }) + '\r\n\r\n';
    const broken = '{broken}\r\n';
    const file = new File([prefix, broken, native({ PRIORITY: '3' })], 'journal.jsonl');
    const visited: [number, number][] = [];
    const result = await processLogFile(file, { chunkSizeBytes: 1 }, (line, byte) => visited.push([line, byte]));
    expect(visited).toEqual([[1, 0], [4, new Blob([prefix, broken]).size]]);
    expect(result.entries[0].message).toBe('Copia ñ ✓ 🌋');
    expect(result).toMatchObject({
      parsedLines: 2, invalidLines: 1, totalNonEmptyLines: 3,
      levelCounts: { info: 1, error: 1 }, issues: [{ lineNumber: 3 }],
    });
    expect(result.temporal).toBeUndefined();
  });

  it('supports cancellation during import', async () => {
    const controller = new AbortController();
    const file = new File([(native() + '\n').repeat(75)], 'journal.ndjson');
    await expect(processLogFile(file, {
      signal: controller.signal,
      chunkSizeBytes: 53,
      onProgress: (progress) => { if (progress.bytesRead > 0) controller.abort(); },
    })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it.each([0, 3])('honors a narrower preview limit of %s without losing totals', async (maxStoredEntries) => {
    const file = new File([(native() + '\n').repeat(45)], 'journal.log');
    const result = await processLogFile(file, { maxStoredEntries });
    expect(result.entries).toHaveLength(maxStoredEntries);
    expect(result).toMatchObject({ parsedLines: 45, truncatedEntries: true });
  });

  it('reads 150,001 events via the worker in bounded chunks and limits retained data', async () => {
    const count = 150_000;
    const filler = native() + '\n';
    const large = native({ PRIORITY: '4', MESSAGE: 'mensaje '.repeat(3500) }) + '\n';
    const final = native({ PRIORITY: '3', MESSAGE: 'SYSTEMD_EOF_PROBE' });
    const file = new File([filler, large, filler.repeat(count - 2), 'x'.repeat(12_000), '\n{bad}\n', final], 'journal.ndjson');
    const slice = vi.spyOn(file, 'slice');
    let complete!: (result: WorkerResponse) => void;
    const outcome = new Promise<WorkerResponse>((resolve) => { complete = resolve; });
    const progress: Extract<WorkerResponse, { type: 'progress' }>[] = [];
    const scope = {
      onmessage: undefined as ((event: { data: WorkerRequest }) => void) | undefined,
      postMessage(response: WorkerResponse) {
        if (response.type === 'progress') progress.push(structuredClone(response));
        else complete(structuredClone(response));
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
          format: SYSTEMD_JOURNAL_FORMAT, totalNonEmptyLines: count + 3,
          parsedLines: count + 1, invalidLines: 2, truncatedEntries: true, truncatedIssues: true,
          levelCounts: { info: count - 1, warn: 1, error: 1 },
          issues: [{ lineNumber: count + 1 }],
        },
      });
      if (response.type !== 'completed') throw new Error('Expected completed import');
      expect(response.result.entries).toHaveLength(25);
      expect(response.result.entries[1].metadata.previewTruncated).toBe(true);
      expect(response.result.entries[1].raw).toHaveLength(4096);
      expect(response.result.entries[1].message).toHaveLength(4096);
      expect(response.result.issues[0].raw).toHaveLength(4096);
      expect(progress.at(0)?.progress.stage).toBe('detecting');
      expect(progress.at(-1)?.progress).toMatchObject({ stage: 'completed', bytesRead: file.size, percent: 100 });
      expect(slice.mock.calls.length).toBeGreaterThan(10);
      expect(slice.mock.calls.every(([start, end]) => (end ?? file.size) - (start ?? 0) <= 256 * 1024)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);
});
