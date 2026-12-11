import { expect, it, vi } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';
import type { CompareRequest, CompareResponse, TableRequest, TableResponse } from '../core/logs/processing/tableSession';

type Incoming = WorkerRequest | TableRequest | CompareRequest;
type Response = WorkerResponse | TableResponse | CompareResponse;
type Outgoing = Exclude<Response, { type: 'progress' }>;

const common = '192.0.2.7 - - [11/Dec/2026:15:31:27 +0100] "GET /home HTTP/1.1" 200 512';
const access = (line: string, code: number, method = 'POST') =>
  '2001:db8::8 - - [11/Dec/2026:15:31:27 -0330] "' + method + ' /api/' + line + ' HTTP/2.0" ' + code + ' - "-" "Agent"';
const nginx = '2026/12/11 12:31:03 [error] 555#2: *4 connect() failed';

async function withWorker(run: (send: (data: Incoming) => Promise<Outgoing>) => Promise<void>) {
  const waiters = new Map<number | 'start', (message: Outgoing) => void>();
  const scope = {
    onmessage: undefined as ((message: { data: Incoming }) => void) | undefined,
    postMessage(data: Response) {
      if (data.type === 'progress') return;
      const key = 'id' in data ? data.id : 'start';
      const resolve = waiters.get(key);
      if (resolve) {
        waiters.delete(key);
        resolve(data);
      }
    },
  };
  vi.resetModules();
  vi.stubGlobal('self', scope);
  try {
    await import('./logProcessing.worker');
    await run((data) => new Promise((resolve) => {
      waiters.set('id' in data ? data.id : 'start', resolve);
      scope.onmessage!({ data });
    }));
  } finally {
    vi.unstubAllGlobals();
  }
}

it('processes the entire Access file and filters beyond the retained preview in the same worker', async () => {
  const suffix = [access('import', 503), access('import', 504), access('import-old', 503, 'GET'), access('manual', 404), access('move', 302), access('switch', 101)];
  const lines = [...Array<string>(12_000).fill(common), 'damaged', ...suffix];
  const file = new Blob(['\uFEFF', lines.map((row, i) => row + (i === lines.length - 1 ? '' : ['\r\n', '\r', '\n'][i % 3])).join('')]);
  const slices = vi.spyOn(file, 'slice');
  await withWorker(async (send) => {
    const ready = await send({ type: 'start', file, options: {} });
    expect(ready).toMatchObject({
      type: 'completed', result: {
        format: 'http-access', totalNonEmptyLines: 12_007, parsedLines: 12_006, invalidLines: 1, truncatedEntries: true,
        levelCounts: {}, httpAccess: {
          requests: 12_006, statusFamilies: { '1xx': 1, '2xx': 12_000, '3xx': 1, '4xx': 1, '5xx': 3 },
          statusCounts: { 101: 1, 200: 12_000, 302: 1, 404: 1, 503: 2, 504: 1 },
          variants: { common: 12_000, combined: 6 },
          firstTime: Date.parse('2026-12-11T14:31:27Z'), lastTime: Date.parse('2026-12-11T19:01:27Z'),
        },
      },
    });
    if (ready.type !== 'completed') throw new Error('Expected completed import');
    expect(ready.result.entries).toHaveLength(25);
    expect(ready.result.nginxProblems).toBeUndefined();
    expect(ready.result.nginxSeverity).toBeUndefined();
    expect(ready.result.temporal).toBeUndefined();
    slices.mockClear();
    expect(await send({ type: 'queryAccess', id: 1, query: { text: '' }, page: 0 }))
      .toMatchObject({ type: 'page', total: 12_006, rows: expect.arrayContaining([expect.objectContaining({ lineNumber: 1 })]) });
    expect(slices).not.toHaveBeenCalled();
    const last = await send({ type: 'queryAccess', id: 2, query: { text: '' }, page: 480 });
    expect(last).toMatchObject({ type: 'page', rows: suffix.map((raw, i) => ({ raw, lineNumber: 12_002 + i })) });
    const filtered = await send({ type: 'queryAccess', id: 3, query: { text: 'IMPORT', method: 'POST', status: '5xx' }, page: 0 });
    expect(filtered).toMatchObject({ type: 'page', total: 2, rows: [{ lineNumber: 12_002 }, { lineNumber: 12_003 }] });
    const exact = await send({ type: 'queryAccess', id: 4, query: { text: '', method: 'POST', status: 503 }, page: 0 });
    expect(exact).toMatchObject({ type: 'page', total: 1, rows: [{ lineNumber: 12_002, metadata: { status: 503 } }] });
    slices.mockClear();
    expect(await send({ type: 'queryAccess', id: 5, query: { text: '', method: 'POST', status: 503 }, page: 9 })).toMatchObject({ total: 1, rows: [] });
    expect(slices).not.toHaveBeenCalled();
    expect(await send({ type: 'query', id: 6, query: { text: '', levels: [] }, page: 0 })).toMatchObject({ type: 'page', error: expect.any(String) });
  });
});

it.each([common, access('health', 200)])('imports single-format Access with default Worker options: %s', async (line) => {
  await withWorker(async (send) => {
    expect(await send({ type: 'start', file: new Blob([line]), options: {} }))
      .toMatchObject({ type: 'completed', result: { format: 'http-access', parsedLines: 1 } });
  });
});

it.each(['{"status":200}', common + '\n' + nginx])('rejects unsupported or mixed samples: %s', async (text) => {
  await withWorker(async (send) => {
    expect(await send({ type: 'start', file: new Blob([text]), options: {} })).toMatchObject({ type: 'error', error: { message: expect.stringContaining('no reconoce el formato') } });
  });
});

it('preserves Nginx Error behavior with both detectors enabled', async () => {
  await withWorker(async (send) => {
    const result = await send({ type: 'start', file: new Blob([nginx]), options: {} });
    expect(result).toMatchObject({ type: 'completed', result: { format: 'nginx-error', levelCounts: { error: 1 } } });
    expect(await send({ type: 'query', id: 1, query: { text: 'failed', levels: ['error'] }, page: 0 }))
      .toMatchObject({ type: 'page', total: 1, rows: [{ raw: nginx }] });
    expect(await send({ type: 'queryAccess', id: 2, query: { text: '' }, page: 0 })).toMatchObject({ type: 'page', error: expect.any(String) });
  });
});
