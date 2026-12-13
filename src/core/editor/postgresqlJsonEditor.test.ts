import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('postgresql-jsonlog');
const row = (fields: Record<string, unknown> = {}) => JSON.stringify({
  timestamp: '2026-12-13 15:00:00.001 UTC',
  session_id: '693f0000.1a',
  line_num: 4,
  error_severity: 'ERROR',
  state_code: '23505',
  dbname: 'Orders EU',
  message: 'duplicate key',
  ...fields,
});
const start = { problem: null, text: '', filters: {} };

describe('PostgreSQL log editor', () => {
  it('combines exact filters, searches decoded SQL, and retains original row numbers', async () => {
    const line = row({ statement: 'INSERT INTO "facturación"\nVALUES (1)', detail: 'Clave duplicada' });
    const blob = new Blob(['\uFEFF', line, '\r\n\r\n', row({ dbname: 'Orders EU 2', statement: 'INSERT INTO "facturación"' }),
      '\r', 'not json', '\n', row({ error_severity: 'WARNING', state_code: '01000', message: 'retry' })]);
    const filters = { level: 'ERROR', sqlState: '23505', database: 'Orders EU' };
    expect(await scanMatches(blob, { ...start, filters, text: '"facturación"' }, adapter, undefined, 7)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, text: 'values (1)' }, adapter)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, text: 'clave duplicada' }, adapter)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, filters: { level: 'WARNING' } }, adapter)).toEqual([5]);
    expect(await scanMatches(blob, { ...start, text: 'not json' }, adapter)).toEqual([]);
    await expect(scanMatches(blob, { ...start, filters: { sqlState: '23' } }, adapter)).rejects.toThrow('sqlState');
  });

  it('shows the native timestamp, session and readable SQL plus optional diagnostics', () => {
    const text = row({ statement: 'SELECT 1;\nSELECT 2;', hint: 'Revisa la clave', pid: 26, application_name: 'jobs' });
    const inspection = inspectLogLine({ number: 39, text, related: false, truncated: false }, adapter);
    expect(inspection).toMatchObject({
      badge: { label: 'ERROR', kind: 'level-error' },
      fields: expect.arrayContaining([
        expect.objectContaining({ id: 'timestamp', value: '2026-12-13 15:00:00.001 UTC' }),
        expect.objectContaining({ id: 'code', value: '23505' }),
        expect.objectContaining({ id: 'session', value: '693f0000.1a' }),
      ]),
      sections: [
        { id: 'statement', label: 'Consulta SQL', text: 'SELECT 1;\nSELECT 2;' },
        { id: 'hint', label: 'Sugerencia', text: 'Revisa la clave' },
      ],
    });
    expect(inspectLogLine({ number: 39, text: text.slice(0, 100), related: false, truncated: true }, adapter)).toBeNull();
  });

  it('finds a late SQL match beyond the preview and retrieves its original line via the worker', async () => {
    const received: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') received.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const file = new File([
        (row({ error_severity: 'LOG', state_code: undefined, message: 'checkpoint' }) + '\n').repeat(12_000), '\n',
        row({ statement: 'SELECT 1; -- ' + 'café '.repeat(4000) + 'LOGLENS_PG_END' }),
      ], 'orders.json');
      await scope.onmessage!({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(received.at(-1)).toMatchObject({ type: 'ready', lineCount: 12_002 });
      await scope.onmessage!({ data: {
        type: 'page', id: 1, offset: 0, focusLine: 12_002,
        query: { mode: 'all', text: 'LOGLENS_PG_END', filters: { sqlState: '23505', database: 'Orders EU' } },
      } });
      expect(received.at(-1)).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: 12_002, truncated: true }),
        }]) },
      });
      await scope.onmessage!({ data: { type: 'context', id: 2, first: 12_001, count: 2 } });
      expect(received.at(-1)).toMatchObject({
        type: 'context', id: 2, lines: [{ number: 12_001, text: '' }, { number: 12_002, truncated: true }],
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
