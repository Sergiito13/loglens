import { describe, expect, it, vi } from 'vitest';

import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('mysql-error');
const source = '2026-12-13T20:50:18.390807+01:00';
const row = (level: string, code: string, subsystem: string, message: string, thread = '1') =>
  source + ' ' + thread + ' [' + level + '] [' + code + '] [' + subsystem + '] ' + message;

describe('MySQL error log editor', () => {
  it('combines exact filters with case-insensitive search and preserves physical lines', async () => {
    const file = new Blob(['\uFEFF', row('Error', 'MY-010119', 'Server', 'Conexión cerrada'), '\r\n\r\n',
      row('Error', 'MY-010119', 'InnoDB', 'Conexión cerrada'), '\r',
      'not a native entry', '\n',
      row('Warning', 'MY-010068', 'Server', 'Conexión cerrada')]);
    const query = { problem: null, text: 'conexión', filters: { level: 'Error', errorCode: 'MY-010119', subsystem: 'server' } };
    expect(await scanMatches(file, query, adapter, undefined, 7)).toEqual([1]);
    expect(await scanMatches(file, { ...query, text: 'my-010119', filters: {} }, adapter)).toEqual([1, 3]);
    expect(await scanMatches(file, { ...query, text: 'not a native entry', filters: {} }, adapter)).toEqual([]);
    await expect(scanMatches(file, { ...query, filters: { errorCode: 'MY-01' } }, adapter)).rejects.toThrow('errorCode');
  });

  it('displays the exact native timestamp, code, subsystem and thread ID', () => {
    const text = row('Warning', 'MY-010068', 'Server', 'TLS certificate warning', '18446744073709551615');
    expect(inspectLogLine({ number: 39, text, related: false, truncated: false }, adapter)).toMatchObject({
      badge: { label: 'Warning', kind: 'level-warn' },
      message: 'TLS certificate warning',
      fields: [
        { id: 'timestamp', value: source },
        { id: 'errorCode', value: 'MY-010068' },
        { id: 'subsystem', value: 'Server' },
        { id: 'threadId', value: '18446744073709551615' },
      ],
    });
  });

  it('finds an error after the initial preview and opens the original line via the editor worker', async () => {
    const messages: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') messages.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const final = row('Error', 'MY-010119', 'Server', 'LOGLENS_MYSQL_END');
      const file = new File([
        (row('Note', 'MY-013576', 'InnoDB', 'InnoDB initialized') + '\r\n').repeat(12_000), '\r\n', final,
      ], 'mysql.err');
      await scope.onmessage!({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: 12_002 });
      await scope.onmessage!({ data: {
        type: 'page', id: 1, offset: 0, focusLine: 12_002,
        query: { mode: 'all', text: 'LOGLENS_MYSQL_END', filters: { level: 'Error', errorCode: 'MY-010119' } },
      } });
      expect(messages.at(-1)).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: [
          { kind: 'gap', first: 1, last: 12_001 },
          { kind: 'line', row: { number: 12_002, text: final } },
        ] },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
