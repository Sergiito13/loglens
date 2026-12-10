import { expect, it, vi } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';
import type { CompareRequest, CompareResponse, TableRequest, TableResponse } from '../core/logs/processing/tableSession';

it('serves unfiltered pages from the import index in the same worker', async () => {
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

    const from = '2026-11-13T08:16';
    const end = '2026-11-13T08:17';
    const one = await send({
      type: 'query',
      id: 3,
      query: { ...query, range: { from, through: from } },
      page: 0,
    });
    expect(one).toMatchObject({ type: 'page', total: 1, rows: [{ lineNumber: 602 }] });
    const two = await send({
      type: 'query',
      id: 4,
      query: { ...query, range: { from, through: end } },
      page: 0,
    });
    expect(two).toMatchObject({
      type: 'page',
      total: 2,
      rows: [{ lineNumber: 602 }, { lineNumber: 603 }],
    });
    const shifted = await send({
      type: 'query',
      id: 5,
      query: { ...query, range: { from: end, through: end } },
      page: 0,
    });
    expect(shifted).toMatchObject({ type: 'page', total: 1, rows: [{ lineNumber: 603 }] });
    const start = Date.parse('2026-11-13T08:16:00Z');
    expect(await send({ type: 'comparePeak', id: 5, window: { start, end: start } })).toMatchObject({
      type: 'comparison', id: 5, result: { covered: true, changes: [] },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
