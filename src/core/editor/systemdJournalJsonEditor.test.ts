import { describe, expect, it, vi } from 'vitest';
import { SYSTEMD_JOURNAL_ERROR_FILTER } from './adapters/systemdJournalJson.adapter';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('systemd-journal-json');
const bootId = '29ff28dbaa864c38afa6bf7d4f4ceef7';
const line = (fields: Record<string, unknown> = {}) => JSON.stringify({
  __REALTIME_TIMESTAMP: '1797336000123456',
  __CURSOR: 's=a;i=123',
  _BOOT_ID: bootId,
  _HOSTNAME: 'lab-node',
  _SYSTEMD_UNIT: 'backup.service',
  SYSLOG_IDENTIFIER: 'backup',
  _PID: '812',
  PRIORITY: '3',
  MESSAGE: 'No se pudo guardar',
  ...fields,
});
const start = { problem: null, text: '', filters: {} };

describe('systemd Journal JSON editor', () => {
  it('combines exact filters, decoded text and physical line numbers across chunks', async () => {
    const match = line({ MESSAGE: 'Error "inválido"\nRuta de copia 🌋' });
    const blob = new Blob(['\uFEFF', match, '\r\n\r\n',
      line({ _SYSTEMD_UNIT: 'backup-worker.service' }), '\n',
      '{broken}', '\n',
      line({ _HOSTNAME: 'another-node', PRIORITY: '0' }), '\n',
      line({ _BOOT_ID: 'a'.repeat(32), PRIORITY: '2' }), '\n',
      line({ _SYSTEMD_UNIT: undefined, SYSLOG_IDENTIFIER: 'backup.service', PRIORITY: '4' })]);
    const filters = { level: SYSTEMD_JOURNAL_ERROR_FILTER, service: 'backup.service', hostname: 'LAB-NODE', bootId: bootId.toUpperCase() };
    expect(await scanMatches(blob, { ...start, filters, text: '"inválido"' }, adapter, undefined, 7)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, filters }, adapter)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, filters: { level: SYSTEMD_JOURNAL_ERROR_FILTER } }, adapter)).toEqual([1, 3, 5, 6]);
    expect(await scanMatches(blob, { ...start, filters: { level: 'warn', service: 'backup.service' } }, adapter)).toEqual([7]);
    expect(await scanMatches(blob, { ...start, text: 'another-node' }, adapter)).toEqual([5]);
    expect(await scanMatches(blob, { ...start, text: 'broken' }, adapter)).toEqual([]);
  });

  it.each<Record<string, string>>([
    { bootId: '123' }, { bootId: 'g'.repeat(32) }, { service: 'one\ntwo' },
    { hostname: 'x'.repeat(257) }, { level: 'fatal' },
   ])('rejects invalid filters: %j', async (filters) => {
    await expect(scanMatches(new Blob([line()]), { ...start, filters }, adapter)).rejects.toThrow();
  });

  it('exposes native inspector fields without dropping priority zero', () => {
    const raw = line({ PRIORITY: '0', MESSAGE: 'Primera línea\nSegunda línea' });
    const view = inspectLogLine({ number: 39, text: raw, related: false, truncated: false }, adapter);
    expect(view).toMatchObject({
      badge: { label: 'Emergencia', kind: 'level-crit' },
      message: 'Primera línea\nSegunda línea',
      fields: expect.arrayContaining([
        expect.objectContaining({ id: 'timestamp', value: '2026-12-15T12:00:00.123Z' }),
        expect.objectContaining({ id: 'sourceTimestamp', value: '1797336000123456' }),
        expect.objectContaining({ id: 'service', value: 'backup.service' }),
        expect.objectContaining({ id: 'bootId', value: bootId }),
        expect.objectContaining({ id: 'priority', value: 0 }),
      ]),
      sections: [{ id: 'cursor', label: 'Cursor del journal', text: 's=a;i=123' }],
    });
    expect(inspectLogLine({ number: 40, text: '{', related: false, truncated: true }, adapter)).toBeNull();
  });

  it('finds an event at line 12,002 and loads its context from the original file', async () => {
    const received: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') received.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const final = line({ MESSAGE: 'LOGLENS_SYSTEMD_END' });
      const file = new File([
        (line({ PRIORITY: '6', MESSAGE: 'Copia terminada 🌋' }) + '\r\n').repeat(12_000),
        '\r\n', final,
      ], 'journal.ndjson');
      await scope.onmessage!({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(received.at(-1)).toMatchObject({ type: 'ready', lineCount: 12_002 });
      await scope.onmessage!({ data: {
        type: 'page', id: 1, offset: 0, focusLine: 12_002,
        query: { mode: 'all', text: 'LOGLENS_SYSTEMD_END',
          filters: { level: SYSTEMD_JOURNAL_ERROR_FILTER, service: 'backup.service', bootId } },
      } });
      expect(received.at(-1)).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: 12_002, truncated: false, text: final }),
        }]) },
      });
      await scope.onmessage!({ data: { type: 'context', id: 2, first: 12_001, count: 2 } });
      expect(received.at(-1)).toMatchObject({
        type: 'context', id: 2, lines: [{ number: 12_001, text: '' }, { number: 12_002, text: final }],
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it('selects only incident records in an exact UTC half-open window', async () => {
  const t=1797336000123;
  const blob=new Blob([line({PRIORITY:'0'}),'\n',line({PRIORITY:'6'}),'\n',
    line({PRIORITY:'4',__REALTIME_TIMESTAMP:String(BigInt(t+1)*1000n)}),'\n{bad}']);
  expect(await scanMatches(blob,{...start,filters:{journalWindow:t+':'+(t+1)}},adapter)).toEqual([1]);
  expect(await scanMatches(blob,{...start,filters:{journalRecord:'valid'}},adapter)).toEqual([1,2,3]);
  expect(await scanMatches(blob,{...start,filters:{journalRecord:'incident'}},adapter)).toEqual([1,3]);
});