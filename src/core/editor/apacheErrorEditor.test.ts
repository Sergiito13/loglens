import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('apache-error');
const prefix = '[Thu Dec 17 10:11:12.123456 2026] ';
const row = prefix + '[proxy_fcgi:error] [pid 42:tid 9007199254740993] [client 192.0.2.1:4123] AH01071: conexión cerrada';

describe('Apache error editor', () => {
  it('combines exact filters and case-insensitive search over the original file', async () => {
    const file = new Blob([row, '\r\n\r\n', row.replace('proxy_fcgi', 'core'), '\n', row.replace(':error]', ':warn]')]);
    const query = { problem: null, text: 'CONEXIÓN', filters: { level: 'error', module: 'PROXY_FCGI', apacheCode: 'ah01071' } };
    expect(await scanMatches(file, query, adapter, undefined, 7)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters: {} }, adapter)).toEqual([1, 3, 4]);
    await expect(scanMatches(file, { ...query, filters: { apacheCode: 'AH01' } }, adapter)).rejects.toThrow('apacheCode');
  });

  it('preserves thread and client identifiers in the inspector', () => {
    expect(inspectLogLine({ number: 39, text: row, related: false, truncated: false }, adapter)).toMatchObject({
      badge: { label: 'error', kind: 'level-error' },
      fields: expect.arrayContaining([
        expect.objectContaining({ id: 'tid', value: '9007199254740993' }),
        expect.objectContaining({ id: 'client', value: '192.0.2.1:4123' }),
      ]),
    });
  });

  it('locates an event beyond the preview through the editor worker', async () => {
    const messages: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') messages.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const final = row + ' APACHE_UNIQUE_END';
      const file = new File([(row + '\r\n').repeat(12_000), '\r\n', final], 'error.log');
      await scope.onmessage!({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: 12_002 });
      await scope.onmessage!({ data: {
        type: 'page', id: 1, offset: 0, focusLine: 12_002,
        query: { mode: 'all', text: 'APACHE_UNIQUE_END', filters: { module: 'proxy_fcgi' } },
      } });
      expect(messages.at(-1)).toMatchObject({
        type: 'page', page: { totalItems: 1, blocks: [
          { kind: 'gap', first: 1, last: 12_001 },
          { kind: 'line', row: { number: 12_002, text: final } },
        ] },
      });
    } finally { vi.unstubAllGlobals(); }
  });
});
