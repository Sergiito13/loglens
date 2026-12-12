import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';
import { CLOUDFLARE_HTTP_FORMAT, parseCloudflareHttpLine } from '../parsers/cloudflareHttp.parser';
import { parseLogText } from '../parsers/parseLogText';
import { processLogFile } from '../processing/processLogFile';

const rfc3339 = '2026-12-12T19:55:41.123456789Z';
const unixNano = (BigInt(Date.parse(rfc3339.slice(0, 19) + 'Z')) * 1_000_000n + 123_456_789n).toString();
const standardKeys = { RayID: '8deadc0de0000001', ClientRequestHost: 'shop.example', ClientRequestMethod: 'GET', EdgeResponseStatus: 200 };
const dashboard = JSON.stringify({ ...standardKeys, EdgeStartTimestamp: rfc3339, ClientRequestPath: '/images/logo.svg', OriginResponseStatus: 0, CacheCacheStatus: 'hit' });
const api = JSON.stringify({ ...standardKeys, ClientRequestURI: '/api/v2/orders?id=42' }).slice(0, -1) + ',"EdgeStartTimestamp":' + unixNano + '}';
const nginx = '2026/12/12 19:56:00 [error] 1#1: *1 upstream timed out';
const laravel = '[2026-12-12 19:55:41] production.ERROR: Connection refused';
const common = '192.0.2.12 - - [12/Dec/2026:19:55:41 +0000] "GET / HTTP/1.1" 200 512';
const compose = 'web-1 | ' + rfc3339 + ' application ready';

describe('Cloudflare HTTP Requests', () => {
  it.each([dashboard, api])('detects dashboard and API exports by content', async (raw) => {
    expect(await detectFileFormat(new File(['\uFEFF', raw, '\r\n'], 'anything.txt'))).toMatchObject({
      format: CLOUDFLARE_HTTP_FORMAT, name: 'Cloudflare HTTP Requests', matchedLines: 1, sampledLines: 1,
    });
  });

  it('preserves the original line and precise numeric timestamp without inventing optional fields', () => {
    const raw = '  ' + api;
    const entry = parseCloudflareHttpLine(raw, 7);
    expect(entry).toEqual({
      format: CLOUDFLARE_HTTP_FORMAT, lineNumber: 7, timestamp: rfc3339, level: 'access',
      message: 'GET /api/v2/orders?id=42', raw,
      metadata: {
        path: '/api/v2/orders', uri: '/api/v2/orders?id=42', method: 'GET', host: 'shop.example',
        rayId: standardKeys.RayID, edgeStatus: 200, sourceTimestamp: unixNano,
      },
    });
  });

  it('tracks only the top-level timestamp, not strings, arrays or nested records', () => {
    const tricky = api.slice(0, -1) + ',"nested":[{"EdgeStartTimestamp":123}],"example":"\\"EdgeStartTimestamp\\":555"}';
    expect(parseCloudflareHttpLine(tricky, 1)?.timestamp).toBe(rfc3339);
    expect(parseCloudflareHttpLine(api.slice(0, -1) + ',"EdgeStartTimestamp":' + (BigInt(unixNano) + 1n).toString() + '}', 1)?.timestamp)
      .toBe('2026-12-12T19:55:41.123456790Z');
  });

  it('keeps origin 0 distinct from missing status or a cache hit', () => {
    const timeout = JSON.stringify({ ...standardKeys, EdgeResponseStatus: 524, OriginResponseStatus: 0, CacheCacheStatus: 'miss',
      EdgeStartTimestamp: '2026-12-12T20:55:41.123456789+01:00', ClientRequestPath: '/api/v2/orders' });
    expect(parseCloudflareHttpLine(dashboard, 1)?.metadata).toMatchObject({ edgeStatus: 200, originStatus: 0, cacheStatus: 'hit' });
    expect(parseCloudflareHttpLine(timeout, 2)).toMatchObject({ timestamp: rfc3339, metadata: { edgeStatus: 524, originStatus: 0, cacheStatus: 'miss' } });
    expect(parseCloudflareHttpLine(api, 3)?.metadata).not.toHaveProperty('originStatus');
  });

  it.each([
    '{"timestamp":123,"message":"ok","status":200}', '[{"status":200}]', '{"event":{"request":{"method":"GET"}},"outcome":"ok","scriptName":"shop"}',
    dashboard.slice(0, -1), JSON.stringify({ ...standardKeys, EdgeStartTimestamp: rfc3339 }),
    dashboard.replace(standardKeys.RayID, 'invalid-ray'),
    dashboard.replace(rfc3339, '2026-02-30T19:55:41Z'),
    dashboard.replace(rfc3339, '2026-12-12T19:55:41+25:00'),
    dashboard.replace('"EdgeResponseStatus":200', '"EdgeResponseStatus":"200"'),
    api.replace(unixNano, '1800000000'),
    api.replace(unixNano, '1.8e18'),
    api.replace('/api/v2/orders?id=42', 'https://other.example/path'),
  ])('does not classify a different or invalid shape: %s', (raw) => {
    expect(parseCloudflareHttpLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).toBe('unknown');
  });

  it.each([[nginx, 'nginx-error'], [laravel, 'laravel'], [common, 'http-access'],
    [common + ' "-" "QA Browser"', 'http-access'], [compose, 'docker-compose']])('leaves other formats and rejects mixtures', (raw, expected) => {
    expect(detectLogFormat(raw).format).toBe(expected);
    expect(detectLogFormat([api, dashboard, raw].join('\n')).format).toBe('unknown');
  });

  it('parses repeated Ray IDs as separate physical lines and reports malformed rows', () => {
    const parsed = parseLogText([dashboard, api, 'bad'].join('\r\n'), CLOUDFLARE_HTTP_FORMAT);
    expect(parsed.entries.map((entry) => [entry.lineNumber, entry.metadata.rayId])).toEqual([[1, standardKeys.RayID], [2, standardKeys.RayID]]);
    expect(parsed.issues).toMatchObject([{ lineNumber: 3, raw: 'bad' }]);
    expect(parsed.totalNonEmptyLines).toBe(3);
  });

  it('keeps sample size bounded and accepts files through streaming with a late record', async () => {
    const file = new File([Array<string>(12_000).fill(dashboard).join('\n'), '\n', api], 'cloudflare.log');
    expect(await detectFileFormat(file)).toMatchObject({ format: CLOUDFLARE_HTTP_FORMAT, matchedLines: 50, sampledLines: 50 });
    expect(await processLogFile(file, { maxStoredEntries: 1, chunkSizeBytes: 1271 })).toMatchObject({
      format: CLOUDFLARE_HTTP_FORMAT, parsedLines: 12_001, invalidLines: 0, truncatedEntries: true,
    });
  });
});
