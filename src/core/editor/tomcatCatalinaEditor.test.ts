import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { buildLineIndex } from './lineIndex';
import { readLogTrace } from './laravelTrace';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';
import { catalinaError, catalinaInfo, catalinaTrace } from '../logs/parsers/fixtures/tomcatCatalinaFixture';

const adapter = getEditorAdapter('tomcat-catalina');
const query = { problem: null, text: '', filters: {} };
const filters = { level: 'SEVERE', logger: 'org.apache.catalina.core.StandardWrapperValve', exceptionClass: 'java.lang.IllegalStateException' };

describe('Tomcat Catalina editor', () => {
  it('finds exact source, severity and exception on original record, across UTF-8 chunks', async () => {
    const file = new Blob(['\uFEFF', [catalinaInfo, catalinaError, ...catalinaTrace, catalinaError.replace('StandardWrapperValve', 'StandardHostValve'), ...catalinaTrace].join('\r\n')]);
    expect(await scanMatches(file, { ...query, filters, text: 'conexión' }, adapter, undefined, 7)).toEqual([2]);
    expect(await scanMatches(file, { ...query, text: 'invoke' }, adapter)).toEqual([2, 7]);
    expect(await scanMatches(file, { ...query, filters: { logger: 'org.apache.catalina.core.StandardWrapper' } }, adapter)).toEqual([]);
    await expect(scanMatches(file, { ...query, filters: { level: 'ERROR' } }, adapter)).rejects.toThrow('level');
  });

  it('searches past the trace preview and never joins invalid lines or creates matches per frame', async () => {
    const file = new Blob([(catalinaInfo + '\n').repeat(12_000), catalinaError + '\n',
      (catalinaTrace[1] + '\n').repeat(1200), catalinaTrace[2], '\nunknown\n', '\tjava.lang.IllegalStateException: orphan-only']);
    expect(await scanMatches(file, { ...query, text: 'conexión' }, adapter)).toEqual([12_001]);
    expect(await scanMatches(file, { ...query, text: 'Payment.java' }, adapter)).toEqual([12_001]);
    const index = await buildLineIndex(file);
    expect(await readLogTrace(file, index, 12_001, adapter.format)).toMatchObject({
      firstLine: 12_002, lastLine: 13_202, truncated: true,
    });
    expect(await readLogTrace(file, index, 12_002, adapter.format)).toBeNull();
    expect(await scanMatches(file, { ...query, text: 'orphan-only' }, adapter)).toEqual([]);
  });

  it('inspects severity, thread, source and method without assigning a timezone', () => {
    const row = { number: 2, text: catalinaError, related: false, truncated: false };
    const inspected = inspectLogLine(row, adapter);
    expect(inspected).toMatchObject({ message: 'Petición fallida', badge: { label: 'SEVERE', kind: 'level-error' } });
    expect(inspected?.fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'thread', value: 'http-nio-8080-exec-1' }),
      expect.objectContaining({ id: 'logger', value: 'org.apache.catalina.core.StandardWrapperValve' }),
      expect.objectContaining({ id: 'method', value: 'invoke' }),
      expect.objectContaining({ id: 'timestamp', value: '2026-12-13 10:11:13.234' }),
    ]));
    expect(inspectLogLine({ ...row, truncated: true }, adapter)).toBeNull();
  });

  it('opens the actual editor worker, navigates to original physical line and retrieves the trace', async () => {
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
      const file = new File([(catalinaInfo + '\n').repeat(n - 1), catalinaError, '\n', catalinaTrace.join('\n')], 'catalina.out');
      await send({ type: 'open', file, formatId: adapter.format, problem: null });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: n + catalinaTrace.length });
      await send({ type: 'page', id: 1, offset: 0, focusLine: n, query: { mode: 'all', text: 'Conexión', filters } });
      expect(messages.at(-1)).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: n, text: catalinaError }),
        }]) },
      });
      await send({ type: 'trace', id: 3, line: n });
      expect(messages.at(-1)).toEqual({
        type: 'trace', id: 3, line: n, trace: {
          firstLine: n + 1, lastLine: n + catalinaTrace.length, text: catalinaTrace.join('\n'), truncated: false,
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
