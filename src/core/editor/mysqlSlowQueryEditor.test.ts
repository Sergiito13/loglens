import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
import { buildLineIndex } from './lineIndex';
import { readMysqlSlowQueryRecord } from './mysqlSlowQueryRecord';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('mysql-slow-query');
const header = '# Time: 2026-12-17T10:00:31.123456Z';
const make = (thread: number, sql: string, database = '', duration = '1.000001') => [
  header, '# User@Host: app[app] @ localhost [::1]  Id: ' + thread,
  '# Query_time: ' + duration + ' Lock_time: 0.000002 Rows_sent: 2 Rows_examined: 4242',
  ...(database ? ['use ' + database + ';'] : []), 'SET timestamp=1797501630;', sql,
].join('\n');

describe('MySQL slow-query editor', () => {
  it('finds SQL beyond preview bounds and combines filters at the event header', async () => {
    const first = make(42, "SELECT '" + 'x'.repeat(39_000) + "', 'Canarias🌋';", 'reporting');
    const second = make(43, "SELECT 'Canarias🌋';", '', '0.500000');
    const admin = make(42, '# administrator command: Quit;');
    const malformed = make(42, "SELECT 'Canarias🌋'", 'reporting');
    const file = new Blob(['\uFEFF', first, '\r\n', second, '\r\n', admin, '\r\n', malformed]);
    const query = { problem: null, text: 'CANARIAS🌋', filters: {} };
    expect(await scanMatches(file, query, adapter, undefined, 73)).toEqual([1, 7]);
    expect(await scanMatches(file, { ...query, filters: { database: 'reporting', minQueryMs: '1000.001', threadId: '42' } }, adapter)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters: { minQueryMs: '1000.002' } }, adapter)).toEqual([]);
    expect(await scanMatches(file, { ...query, text: '', filters: { statementKind: 'administrator-command' } }, adapter)).toEqual([12]);
  });

  it('reads the selected event from a later checkpoint and bounds its inspector SQL', async () => {
    const prefix = 'linea sin evento\n'.repeat(140);
    const file = new Blob([prefix, make(7, "SELECT '" + 'x'.repeat(39_000) + "';", 'reporting'), '\n', make(8, 'SELECT 2;')]);
    const idx = await buildLineIndex(file, undefined, 7);
    expect(await readMysqlSlowQueryRecord(file, idx, 140)).toBeNull();
    const record = await readMysqlSlowQueryRecord(file, idx, 141);
    expect(record).toMatchObject({ lineNumber: 141, metadata: { endLineNumber: 146, previewTruncated: true, database: 'reporting', threadId: '7' } });
    expect(record?.message.length).toBe(32768);
    expect(record?.raw.length).toBe(32768);
    if (!record) throw new Error('Missing record');
    expect(adapter.inspect(record).fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'database', value: 'reporting' }),
      expect.objectContaining({ id: 'rowsExamined', value: 4242 }),
    ]));
    expect((await readMysqlSlowQueryRecord(file, idx, 147))?.message).toBe('SELECT 2;');
  });

  it('uses the editor worker protocol for search and inspection', async () => {
    const responses: EditorResponse[] = [];
    const scope = {
      onmessage: undefined as ((event: { data: EditorRequest }) => Promise<void>) | undefined,
      postMessage(response: EditorResponse) { responses.push(structuredClone(response)); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const file = new File([make(11, 'SELECT 1;'), '\n', make(12, 'SELECT\n marker;')], 'slow.log');
      await scope.onmessage!({ data: { type: 'open', file, formatId: 'mysql-slow-query', problem: null } });
      await scope.onmessage!({ data: { type: 'page', id: 1, query: { mode: 'all', text: 'marker', filters: {} }, offset: 0 } });
      expect(responses.find((message) => message.type === 'page')).toMatchObject({
        page: { totalItems: 1, blocks: expect.arrayContaining([expect.objectContaining({ row: expect.objectContaining({ number: 6 }) })]) },
      });
      await scope.onmessage!({ data: { type: 'mysqlRecord', id: 2, line: 6 } });
      expect(responses.at(-1)).toMatchObject({ type: 'mysqlRecord', id: 2, record: { lineNumber: 6, message: 'SELECT\n marker;' } });
    } finally { vi.unstubAllGlobals(); }
  });
});

it('matches normalized query group plus exact database, not literals or truncated statements', async () => {
  const file = new Blob([
    make(1, 'SELECT id FROM orders WHERE customer = 1;', 'sales', '1.000000'), '\n',
    make(2, 'select id from orders where customer = 2;', 'sales', '5.000000'), '\n',
    make(3, 'SELECT id FROM orders WHERE customer = 3;', 'reporting', '15.000000'), '\n',
    make(4, 'SELECT id FROM orders WHERE customer = 4;', '', '0.999999'), '\n',
    make(5, 'SELECT id FROM orders WHERE customer = 5;' + ' '.repeat(4500), 'sales'), '\n',
    make(6, '# administrator command: Quit;', 'sales', '20.000000'),
  ]);
  const matching = (filters: Record<string, string>) => scanMatches(file, { problem: null, text: '', filters }, adapter);
  expect(await matching({ queryGroup: JSON.stringify(['sales', 'SELECT id FROM orders WHERE customer = ?']) })).toEqual([1, 7]);
  expect(await matching({ queryGroup: JSON.stringify([null, 'SELECT id FROM orders WHERE customer = ?']) })).toEqual([19]);
  expect(await matching({ queryBand: '1to5' })).toEqual([1, 24]);
  expect(await matching({ queryBand: '5to15' })).toEqual([7]);
  expect(await matching({ queryBand: 'over15' })).toEqual([13]);
  expect(await matching({ queryActivity: 'lock' })).toEqual([1, 7, 13, 19, 24]);
  await expect(matching({ queryGroup: 'not json' })).rejects.toThrow('queryGroup');
});