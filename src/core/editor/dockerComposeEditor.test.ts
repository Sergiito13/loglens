import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { highlightLog } from './highlight';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';

const stamp = '2026-12-12T18:31:02.123456789Z';
const row = (name: string, text: string) => name + '  | ' + stamp + ' ' + text;
const adapter = getEditorAdapter('docker-compose');

describe('Docker Compose editor', () => {
  it('uses the exact container rather than substrings or a name in the message', async () => {
    const web = row('web-1', 'ready');
    const lines = [
      ...Array<string>(10_005).fill(web),
      row('db-10', 'ready'),
      row('db-2', 'db-1 ready elsewhere'),
      row('DB-1', 'uppercase container'),
      row('db-1', 'ready'),
      'db-1 | not a dated record',
      row('db-1', 'stopped'),
    ];
    const file = new Blob(['\uFEFF', lines.join('\r\n')]);
    const query = { problem: null, text: '', filters: { container: 'db-1' } };
    expect(await scanMatches(file, query, adapter, undefined, 73)).toEqual([10_009, 10_011]);
    expect(await scanMatches(file, { ...query, text: 'ready' }, adapter)).toEqual([10_009]);
    expect(await scanMatches(file, { ...query, filters: { container: 'missing' } }, adapter)).toEqual([]);
  });

  it('keeps BOM, CRLF and non-ASCII message handling consistent at byte boundaries', async () => {
    const first = row('api_1.2', 'café');
    const file = new Blob(['\uFEFF', first, '\r\n', row('api_1', 'café')]);
    expect(await scanMatches(file, { problem: null, text: 'café', filters: { container: 'api_1.2' } }, adapter, undefined, 1))
      .toEqual([1]);
    await expect(scanMatches(file, { problem: null, text: '', filters: { container: 'api*' } }, adapter))
      .rejects.toThrow('filtro container');
  });

  it('shows container and UTC timestamp without guessing severity and preserves original text', () => {
    const raw = row('db-1', 'ERROR here | ' + stamp);
    const inspection = inspectLogLine({ number: 12, text: raw, related: false, truncated: false }, adapter);
    expect(inspection).toEqual({
      message: 'ERROR here | ' + stamp,
      fields: [
        { id: 'container', label: 'Contenedor', value: 'db-1' },
        { id: 'timestamp', label: 'Fecha (UTC)', value: '2026-12-12 18:31:02.123456789' },
      ],
      actions: [],
    });
    const pieces = highlightLog(raw, adapter, undefined, '');
    expect(pieces.map(({ start, end }) => raw.slice(start, end)).join('')).toBe(raw);
    expect(pieces.filter((piece) => piece.kind).map(({ start, end, kind }) => [kind, raw.slice(start, end)]))
      .toEqual([['id', 'db-1'], ['date', stamp]]);
  });
});
