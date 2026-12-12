import { expect, it, vi } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

it('returns Compose counts for the whole file even when the preview cannot contain a late container', async () => {
  const web = 'web-1 | 2026-12-12T18:32:00.999999999Z request done';
  const database = 'db-2  | 2026-12-12T18:32:01.000000001Z ready';
  const request: WorkerRequest = {
    type: 'start',
    file: new Blob([Array<string>(12_000).fill(web).join('\n'), '\nnoise\n', database]),
    options: { chunkSizeBytes: 2048 },
  };
  vi.resetModules();
  try {
    let finish!: (value: WorkerResponse) => void;
    const final = new Promise<WorkerResponse>((resolve) => { finish = resolve; });
    const scope = {
      onmessage: undefined as ((event: { data: WorkerRequest }) => void) | undefined,
      postMessage(response: WorkerResponse) {
        if (response.type !== 'progress') finish(structuredClone(response));
      },
    };
    vi.stubGlobal('self', scope);
    await import('./logProcessing.worker');
    scope.onmessage!({ data: request });
    const response = await final;
    expect(response).toMatchObject({
      type: 'completed',
      result: {
        format: 'docker-compose', parsedLines: 12_001, invalidLines: 1, totalNonEmptyLines: 12_002,
        truncatedEntries: true, levelCounts: { UNKNOWN: 12_001 },
        dockerCompose: {
          lines: 12_001,
          firstTimestamp: '2026-12-12T18:32:00.999999999Z',
          lastTimestamp: '2026-12-12T18:32:01.000000001Z',
          containers: [
            { container: 'web-1', lines: 12_000 }, { container: 'db-2', lines: 1 },
          ],
          omittedContainerLines: 0,
        },
        issues: [{ lineNumber: 12_001 }],
      },
    });
    if (response.type !== 'completed') throw new Error('Expected completed import');
    expect(response.result.entries).toHaveLength(25);
    expect(response.result.entries.every((e) => e.metadata.container === 'web-1')).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
