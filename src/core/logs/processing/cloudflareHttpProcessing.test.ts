import { describe, expect, it } from 'vitest';
import { MAX_CLOUDFLARE_CACHE_STATUSES } from '../analysis/cloudflareHttpSummary';
import { processLogFile } from './processLogFile';

function row(fields: Record<string, unknown> = {}) {
  return JSON.stringify({
    EdgeStartTimestamp: '2026-12-12T10:00:00Z',
    ClientRequestHost: 'shop.example',
    ClientRequestMethod: 'GET',
    ClientRequestURI: '/products?page=2',
    RayID: 'aabbccddeeff1234',
    EdgeResponseStatus: 200,
    ...fields,
  });
}

describe('Cloudflare HTTP streaming summaries', () => {
  it('keeps edge, origin and cache independent, including zero vs missing', async () => {
    const rows = [
      row({ EdgeResponseStatus: 524, OriginResponseStatus: 0 }),
      row({ EdgeResponseStatus: 502, OriginResponseStatus: 503, CacheCacheStatus: 'miss' }),
      row({ EdgeResponseStatus: 524, OriginResponseStatus: 200, CacheCacheStatus: 'bypass' }),
      row({ EdgeResponseStatus: 503 }),
      row({ OriginResponseStatus: 0, CacheCacheStatus: 'hit' }),
      row({ CacheCacheStatus: 'unknown' }),
    ];
    const result = await processLogFile(new Blob([rows.join('\r\n')]), { chunkSizeBytes: 37, maxStoredEntries: 1 });
    expect(result.parsedLines).toBe(6);
    expect(result.entries).toHaveLength(1);
    expect(result.truncatedEntries).toBe(true);
    expect(result.temporal).toBeUndefined();
    expect(result.httpAccess).toBeUndefined();
    expect(result.cloudflareHttp).toMatchObject({
      requests: 6,
      edgeStatuses: [{ status: 200, requests: 2 }, { status: 502, requests: 1 },
        { status: 503, requests: 1 }, { status: 524, requests: 2 }],
      originStatuses: [{ status: 200, requests: 1 }, { status: 503, requests: 1 }],
      originZeroStatus: 2,
      originMissingStatus: 2,
      cacheMissingStatus: 2,
      cacheOmittedStatus: 0,
      cacheStatuses: ['bypass', 'hit', 'miss', 'unknown'].map((status) => ({ status, requests: 1 })),
      edge5xxByOrigin: { origin5xx: 1, otherHttpStatus: 1, zeroStatus: 1, missingStatus: 1 },
    });
  });

  it('orders out-of-order timestamps down to a nanosecond', async () => {
    const result = await processLogFile(new Blob([
      row({ EdgeStartTimestamp: '2026-12-12T11:00:00.000000009+01:00' }), '\n',
      row({ EdgeStartTimestamp: '2026-12-12T10:00:00.000000001Z' }), '\n',
      row(),
    ]));
    expect(result.cloudflareHttp).toMatchObject({
      firstTimestamp: '2026-12-12T10:00:00.000000000Z',
      lastTimestamp: '2026-12-12T10:00:00.000000009Z',
    });
  });

  it('counts valid lines beyond the preview including reused Ray IDs', async () => {
    const result = await processLogFile(new Blob([
      (row() + '\n').repeat(12_000), '\n', 'invalid\n',
      row({ EdgeResponseStatus: 524, OriginResponseStatus: 0, CacheCacheStatus: 'dynamic' }),
    ]));
    expect(result.entries.length).toBeLessThan(12_000);
    expect(result.invalidLines).toBe(1);
    expect(result.issues[0]?.lineNumber).toBe(12_002);
    expect(result.cloudflareHttp).toMatchObject({
      requests: 12_001,
      edgeStatuses: [{ status: 200, requests: 12_000 }, { status: 524, requests: 1 }],
      originZeroStatus: 1,
      cacheStatuses: [{ status: 'dynamic', requests: 1 }],
    });
  });

  it('retains a bounded cache breakdown and counts all excess rows separately', async () => {
    const rows = Array.from({ length: MAX_CLOUDFLARE_CACHE_STATUSES + 1 }, (_, i) =>
      row({ CacheCacheStatus: 'status-' + i }));
    rows.push(row({ CacheCacheStatus: 'status-0' }), row({ CacheCacheStatus: 'x'.repeat(65) }));
    const result = await processLogFile(new Blob([rows.join('\n')]), { maxStoredEntries: 0 });
    expect(result.entries).toHaveLength(0);
    expect(result.cloudflareHttp?.cacheStatuses).toHaveLength(MAX_CLOUDFLARE_CACHE_STATUSES);
    expect(result.cloudflareHttp?.cacheStatuses[0]).toEqual({ status: 'status-0', requests: 2 });
    expect(result.cloudflareHttp).toMatchObject({
      requests: MAX_CLOUDFLARE_CACHE_STATUSES + 3, cacheOmittedStatus: 2,
    });
  });

  it('caps preview strings and invalid samples without affecting analysis', async () => {
    const source = row({ ClientRequestURI: '/products?q=' + 'x'.repeat(9_000) });
    const result = await processLogFile(new Blob([
      (row() + '\n').repeat(10), source, '\n', 'x'.repeat(9_000),
    ]));
    const entry = result.entries.at(-1);
    expect(entry?.metadata.previewTruncated).toBe(true);
    expect(entry?.raw.length).toBe(4096);
    expect(entry?.message.length).toBe(4096);
    expect(entry?.metadata.uri).toHaveLength(4096);
    expect(result.issues[0]?.raw).toHaveLength(4096);
    expect(result.cloudflareHttp?.requests).toBe(11);
  });

  it('does not add Cloudflare results to ordinary HTTP Access logs', async () => {
    const access = '192.0.2.1 - - [12/Dec/2026:10:00:00 +0000] "GET / HTTP/1.1" 200 512';
    const result = await processLogFile(new Blob([(access + '\n').repeat(12)]));
    expect(result.httpAccess).toBeDefined();
    expect(result.cloudflareHttp).toBeUndefined();
  });
});
