import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { buildLineIndex } from './lineIndex';
import { readLogTrace } from './laravelTrace';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('spring-boot');
const info = '2026-12-13T14:48:34.235Z INFO 1245 --- [orders] [main] com.example.Orders : Listo';
const error = '2026-12-13T14:48:35.236Z ERROR 1245 --- [orders] [nio-8080-exec-1] com.example.Payment : No se pudo pagar';
const trace = [
  'java.lang.IllegalStateException: Rechazado',
  '\tat com.example.Payment.send(Payment.java:42)',
  'Caused by: java.net.ConnectException: Conexión rechazada',
  '\t... 5 common frames omitted',
];
const query = { problem: null, text: '', filters: {} };

describe('Spring Boot editor', () => {
  it('combines exact filters and finds trace text on the original event, across UTF-8 chunks', async () => {
    const file = new Blob(['\uFEFF', [info, error, '', ...trace, error.replace('com.example.Payment', 'com.example.Other'), ...trace].join('\r\n')]);
    const filters = { level: 'ERROR', logger: 'com.example.Payment', exceptionClass: 'java.lang.IllegalStateException' };
    expect(await scanMatches(file, { ...query, filters, text: 'conexión' }, adapter, undefined, 7)).toEqual([2]);
    expect(await scanMatches(file, { ...query, text: 'nio-8080' }, adapter)).toEqual([2, 8]);
    expect(await scanMatches(file, { ...query, filters: { logger: 'com.example.Pay' } }, adapter)).toEqual([]);
    await expect(scanMatches(file, { ...query, filters: { level: 'FATAL' } }, adapter)).rejects.toThrow('level');
  });

  it('searches beyond the trace preview and does not create one match per stack frame', async () => {
    const file = new Blob([(info + '\n').repeat(12_000), error + '\n',
      (trace[1] + '\n').repeat(1200), trace[2]]);
    expect(await scanMatches(file, { ...query, text: 'conexión' }, adapter)).toEqual([12_001]);
    expect(await scanMatches(file, { ...query, text: 'Payment.java' }, adapter)).toEqual([12_001]);
    const index = await buildLineIndex(file);
    expect(await readLogTrace(file, index, 12_001, adapter.format)).toMatchObject({
      firstLine: 12_002, lastLine: 13_202, truncated: true,
    });
    expect(await readLogTrace(file, index, 12_002, adapter.format)).toBeNull();
  });

  it('keeps message, thread and logger separate in the inspector', () => {
    const row = { number: 2, text: error, related: false, truncated: false };
    const inspected = inspectLogLine(row, adapter);
    expect(inspected).toMatchObject({ message: 'No se pudo pagar', badge: { label: 'ERROR', kind: 'level-error' } });
    expect(inspected?.fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'thread', value: 'nio-8080-exec-1' }),
      expect.objectContaining({ id: 'logger', value: 'com.example.Payment' }),
    ]));
    expect(inspectLogLine({ ...row, truncated: true }, adapter)).toBeNull();
  });

  it('opens the file, jumps to a matching physical line and reads its trace via the worker', async () => {
    const messages: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { messages.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const send = async (data: EditorRequest) => {
        if (!scope.onmessage) throw new Error('Editor worker did not initialize');
        await scope.onmessage({ data });
      };
      const n = 12_001;
      const file = new File([(info + '\n').repeat(n - 1), error, '\n', trace.join('\n')], 'spring.log');
      await send({ type: 'open', file, formatId: adapter.format, problem: null });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: n + trace.length });
      await send({ type: 'page', id: 1, offset: 0, focusLine: n, query: { mode: 'all', text: 'Conexión', filters: { level: 'ERROR' } } });
      expect(messages.at(-1)).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: n, text: error }),
        }]) },
      });
      await send({ type: 'page', id: 2, offset: 0, focusLine: n, query: { mode: 'all', text: '', filters: {} } });
      expect(messages.at(-1)).toMatchObject({
        type: 'page', id: 2, page: { blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: n + 1, text: trace[0] }),
        }]) },
      });
      await send({ type: 'trace', id: 3, line: n });
      expect(messages.at(-1)).toEqual({
        type: 'trace', id: 3, line: n, trace: {
          firstLine: n + 1, lastLine: n + trace.length, text: trace.join('\n'), truncated: false,
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
