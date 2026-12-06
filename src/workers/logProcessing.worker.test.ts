import { expect, it, vi } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';
import type { TableRequest, TableResponse } from '../core/logs/processing/tableSession';

it('serves unfiltered pages from the import index in the same worker', async () => {
  const lines = Array.from({ length: 603 }, (_, i) =>
    i === 50 ? 'invalid' : `2026/11/13 08:15:32 [warn] 12#0: año 🔍 ${i + 1}`,
  );
  const file = new Blob([
    '\uFEFF',
    ...lines.map((line, i) => line + (i === lines.length - 1 ? '' : ['\r\n', '\r', '\n'][i % 3])),
  ]);
  const slices = vi.spyOn(file, 'slice');
  let finish: (message: WorkerResponse | TableResponse) => void;
  const scope = {
    onmessage: undefined as undefined | ((event: { data: WorkerRequest | TableRequest }) => void),
    postMessage(message: WorkerResponse | TableResponse) {
      if (message.type !== 'progress') finish(message);
    },
  };
  vi.stubGlobal('self', scope);
  const send = (data: WorkerRequest | TableRequest) =>
    new Promise<WorkerResponse | TableResponse>((resolve) => {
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
    slices.mockClear();
    const query = { text: '', levels: [] };
    expect(await send({ type: 'query', id: 1, query, page: 0 })).toMatchObject({
      type: 'page',
      total: 602,
    });
    expect(slices).not.toHaveBeenCalled();
    const last = await send({ type: 'query', id: 2, query, page: 24 });
    if (last.type !== 'page') throw new Error('Expected table page');
    expect(last.rows?.map((entry) => [entry.lineNumber, entry.raw])).toEqual([
      [602, lines[601]],
      [603, lines[602]],
    ]);
    expect(slices.mock.calls).toEqual([
      [file.size - new Blob([lines[601] + '\r' + lines[602]]).size, file.size],
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});
