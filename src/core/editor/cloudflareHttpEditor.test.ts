import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';

const ray = 'aabbccddeeff1234';
const adapter = getEditorAdapter('cloudflare-http');
const row = (extra: Record<string, unknown> = {}) => JSON.stringify({
  EdgeStartTimestamp: '2026-12-12T10:00:00.123456789Z',
  RayID: ray, ClientRequestHost: 'shop.example', ClientRequestMethod: 'GET',
  ClientRequestURI: '/invoices/42?currency=EUR', EdgeResponseStatus: 200, ...extra,
});

describe('Cloudflare editor', () => {
  it('finds exact Ray IDs, including late repeated records, without searching other fields for the ID', async () => {
    const other = row({ RayID: 'aabbccddeeff1235', ClientRequestURI: '/trace/' + ray });
    const file = new Blob(['\uFEFF', (other + '\r\n').repeat(12_000), '\r\n',
      row({ RayID: ray.toUpperCase(), EdgeResponseStatus: 524 }), '\r\n', row()]);
    const query = { problem: null, text: '', filters: { rayId: ray } };
    expect(await scanMatches(file, query, adapter)).toEqual([12_002, 12_003]);
    expect(await scanMatches(file, { ...query, filters: { ...query.filters, edgeStatus: '5xx' } }, adapter)).toEqual([12_002]);
    await expect(scanMatches(file, { ...query, filters: { rayId: 'aabbcc' } }, adapter)).rejects.toThrow('rayId');
  });

  it('combines edge, origin, cache and literal search without treating missing as zero', async () => {
    const rows = [
      row({ EdgeResponseStatus: 524, OriginResponseStatus: 0, CacheCacheStatus: 'dynamic' }),
      row({ EdgeResponseStatus: 524, CacheCacheStatus: 'dynamic' }),
      row({ EdgeResponseStatus: 502, OriginResponseStatus: 503, CacheCacheStatus: 'miss' }),
      row({ EdgeResponseStatus: 524, OriginResponseStatus: 0 }),
      row({ EdgeResponseStatus: 524, OriginResponseStatus: 0, CacheCacheStatus: 'dynamic', ClientRequestURI: '/api' }),
    ];
    const file = new Blob([rows.join('\n')]);
    const query = { problem: null, text: '', filters: { edgeStatus: '524', originStatus: '0' } };
    expect(await scanMatches(file, query, adapter)).toEqual([1, 4, 5]);
    expect(await scanMatches(file, { ...query, filters: { ...query.filters, originStatus: 'missing' } }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { ...query, filters: { ...query.filters, cacheStatus: 'missing' } }, adapter)).toEqual([4]);
    expect(await scanMatches(file, { ...query, text: 'currency=EUR', filters: { ...query.filters, cacheStatus: 'reported:dynamic' } }, adapter)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters: { originStatus: '5xx' } }, adapter)).toEqual([3]);
  });

  it('presents the raw JSON and shows origin zero and unavailable fields differently', () => {
    const raw = row({ EdgeResponseStatus: 524, OriginResponseStatus: 0 });
    const line = { number: 12, text: raw, related: false, truncated: false };
    const inspected = inspectLogLine(line, adapter)!;
    const field = (id: string) => inspected.fields.find((item) => item.id === id)?.value;
    expect(inspected.message).toBe(raw);
    expect(inspected.badge).toEqual({ label: 'Edge 524', kind: 'http-5xx' });
    expect(field('originStatus')).toBe('0 (sin respuesta HTTP)');
    expect(field('cacheStatus')).toBe('Sin dato');
    expect(field('target')).toBe('/invoices/42?currency=EUR');
    expect(field('timestamp')).toBe('2026-12-12T10:00:00.123456789Z');
    expect(inspectLogLine({ ...line, text: row() }, adapter)?.fields.find((item) => item.id === 'originStatus')?.value).toBe('Sin dato');
    expect(inspectLogLine({ ...line, truncated: true }, adapter)).toBeNull();
  });
});
