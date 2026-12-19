import { expect, it, vi } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';
import type { CompareRequest, CompareResponse, TableRequest, TableResponse } from '../core/logs/processing/tableSession';

it('imports Nginx Error and still serves peak comparisons in the same worker', async () => {
  const lines = Array.from({ length: 603 }, (_, i) =>
    i === 601
      ? '2026/11/13 08:16:00 [warn] 12#0: first'
      : i === 602
        ? '2026/11/13 08:17:00 [warn] 12#0: second'
        : i === 50
          ? 'invalid'
          : `2026/11/13 08:15:32 [warn] 12#0: año 🔍 ${i + 1}`,
  );
  const file = new Blob([
    '\uFEFF',
    ...lines.map((line, i) => line + (i === lines.length - 1 ? '' : ['\r\n', '\r', '\n'][i % 3])),
  ]);
  const slices = vi.spyOn(file, 'slice');
  let finish: (message: WorkerResponse | TableResponse | CompareResponse) => void;
  const scope = {
    onmessage: undefined as undefined | ((event: { data: WorkerRequest | TableRequest | CompareRequest }) => void),
    postMessage(message: WorkerResponse | TableResponse | CompareResponse) {
      if (message.type !== 'progress') finish(message);
    },
  };
  vi.stubGlobal('self', scope);
  const send = (data: WorkerRequest | TableRequest | CompareRequest) =>
    new Promise<WorkerResponse | TableResponse | CompareResponse>((resolve) => {
      finish = resolve;
      scope.onmessage!({ data });
    });
  try {
    await import('./logProcessing.worker');
    const chunk = 53;
    const ready = await send({ type: 'start', file, options: { chunkSizeBytes: chunk } });
    expect(ready).toMatchObject({
      type: 'completed',
      result: { parsedLines: 602, invalidLines: 1, levelCounts: { warn: 602 } },
    });
    const ranges = slices.mock.calls;
    expect(ranges[0]).toEqual([0, 65536]);
    expect(ranges.slice(1)).toEqual(
      Array.from({ length: Math.ceil(file.size / chunk) }, (_, i) => [
        i * chunk,
        Math.min(file.size, (i + 1) * chunk),
      ]),
    );
    const start = Date.parse('2026-11-13T08:16:00Z');
    expect(await send({ type: 'comparePeak', id: 5, window: { start, end: start } })).toMatchObject({
      type: 'comparison', id: 5, result: { covered: true, changes: [] },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
