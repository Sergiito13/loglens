import { describe, expect, it } from 'vitest';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { cloudflareDashboardModel } from './cloudflareDashboardModel';

const row = (edge: number, origin: number | null, cache?: string) => JSON.stringify({
  EdgeStartTimestamp: '2026-12-12T10:00:00Z', RayID: 'aabbccddeeff1234', ClientRequestHost: 'shop.example',
  ClientRequestMethod: 'GET', ClientRequestURI: '/invoices', EdgeResponseStatus: edge,
  OriginResponseStatus: origin, CacheCacheStatus: cache,
});

describe('Cloudflare dashboard and editor scopes', () => {
  it('drills into exactly the records behind each breakdown, even for custom cache values', async () => {
    const file = new Blob([[
      row(524, 0, 'miss'), row(502, 503, 'miss'), row(524, 304, 'hit'), row(503, null),
      row(200, 0, 'missing'), row(200, 503, 'future-cache-status'), row(200, 404),
    ].join('\n')]);
    const result = await processLogFile(file);
    const model = cloudflareDashboardModel(result.cloudflareHttp!);
    expect(model.edge5xx).toBe(4);
    expect(model.origin5xx).toBe(2);
    expect(model.edgeErrors.map(({ requests }) => requests)).toEqual([1, 1, 1, 1]);
    const adapter = getEditorAdapter('cloudflare-http');
    const matches = (entry: typeof model.edgeErrors[number]) =>
      scanMatches(file, { problem: null, text: '', filters: entry.filters! }, adapter);
    expect(await Promise.all(model.edgeErrors.map(matches))).toEqual([[2], [3], [1], [4]]);
    for (const entry of [...model.edge, ...model.origin, ...model.cache]) {
      expect(await matches(entry)).toHaveLength(entry.requests);
    }
    const literal = model.cache.find(({ label }) => label === 'missing')!;
    const absent = model.cache.find(({ id }) => id === 'missing')!;
    expect(await matches(literal)).toEqual([5]);
    expect(await matches(absent)).toEqual([4, 7]);
  });

  it('discloses omitted cache states; never creates a filter for the omitted total', async () => {
    const file = new Blob([Array.from({ length: 68 }, (_, index) => row(200, null, 'cache-' + index)).join('\n')]);
    const { cloudflareHttp } = await processLogFile(file);
    const model = cloudflareDashboardModel(cloudflareHttp!);
    expect(model.edge5xx).toBe(0);
    expect(model.cache.find(({ id }) => id === 'omitted')).toEqual({ id: 'omitted', label: 'Estados no desglosados', requests: 4 });
    expect(model.cache.reduce((total, bucket) => total + bucket.requests, 0)).toBe(68);
  });
});
