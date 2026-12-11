import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './registry';
import { inspectLogLine } from '../inspectLine';
import { scanMatches } from '../relatedIndex';

const adapter = getEditorAdapter('http-access');
const entry = (method: string, route: string, status: number, extra = '') =>
  '2001:db8::1 - - [11/Dec/2026:15:00:00 +0100] "' +
  method + ' ' + route + ' HTTP/1.1" ' + status + ' 0' + extra;

describe('HTTP Access editor', () => {
  it('uses the original physical line and exposes Combined fields and UTC', () => {
    const raw = entry('GET', '/items?q=1', 503, ' "https://example.test/" "Test browser"');
    const result = inspectLogLine({ number: 7, text: raw, related: false, truncated: false }, adapter);
    expect(result?.badge).toEqual({ label: 'HTTP 503', kind: 'http-5xx' });
    expect(result?.message).toBe(raw);
    expect(result?.fields).toEqual(expect.arrayContaining([
      { id: 'timestamp', label: 'Fecha (UTC)', value: '2026-12-11 14:00:00' },
      { id: 'client', label: 'Cliente', value: '2001:db8::1' },
      { id: 'request', label: 'Destino', value: '/items?q=1' },
      { id: 'bytes', label: 'Bytes', value: 0 },
      { id: 'referer', label: 'Referer', value: 'https://example.test/' },
      { id: 'user-agent', label: 'User-Agent', value: 'Test browser' },
    ]));
  });

  it('does not invent Combined fields for Common or interpret truncated lines', () => {
    const row = { number: 1, text: '198.51.100.1 - - [11/Dec/2026:15:00:00 +0000] "-" 400 -', related: false, truncated: false };
    const fields = inspectLogLine(row, adapter)?.fields;
    expect(fields?.some(({ id }) => id === 'referer' || id === 'user-agent')).toBe(false);
    expect(fields?.find(({ id }) => id === 'method')?.value).toBeNull();
    expect(fields?.find(({ id }) => id === 'bytes')?.value).toBeNull();
    expect(inspectLogLine({ ...row, truncated: true }, adapter)).toBeNull();
  });

  it('combines raw text, exact method and exact code or family beyond 10,000 lines', async () => {
    const filler = (entry('GET', '/other', 200) + '\n').repeat(10_001);
    const file = new Blob([filler, [
      entry('GET', '/target', 502), entry('POST', '/target', 503),
      'invalid /target', entry('POST', '/target', 502), entry('POST', '/other', 503),
    ].join('\r\n')]);
    const query = { problem: null, text: '/TARGET', filters: { method: 'POST', status: '5xx' } };
    expect(await scanMatches(file, query, adapter)).toEqual([10_003, 10_005]);
    expect(await scanMatches(file, { ...query, filters: { ...query.filters, status: '503' } }, adapter)).toEqual([10_003]);
    expect(await scanMatches(file, { ...query, filters: { ...query.filters, status: '4xx' } }, adapter)).toEqual([]);
  });
});
