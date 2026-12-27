import { describe, expect, it } from 'vitest';
import { caddyRow } from '../parsers/fixtures/caddyAccessFixture';
import { parseCaddyAccessLine } from '../parsers/caddyAccess.parser';
import { processLogFile } from '../processing/processLogFile';
import { CaddyAccessAggregator } from './caddyAccessSummary';
import { createHttp5xxPeakRange, isWithinErrorPeak } from '../processing/tableTimeRange';

describe('Caddy full-file summary', () => {
  it('reports absent latency and separates the same route across domains', () => {
    const aggregator = new CaddyAccessAggregator();
    const add = (line: number, extra: Record<string, unknown>) => aggregator.add(parseCaddyAccessLine(caddyRow(extra), line)!);
    add(1, { duration: undefined });
    expect(aggregator.result().p95Ms).toBeNull();
    add(2, { duration: .012, request: { host: 'beta.example', method: 'GET', uri: '/health' } });
    add(3, { duration: .65 });
    add(4, { duration: .25 });
    const result = aggregator.result();
    expect(result).toMatchObject({ requests: 4, latencySamples: 3, p95Ms: 650 });
    expect(result.slowRoutes).toEqual([
      { host: 'app.example', method: 'GET', path: '/health', line: 3, samples: 2, p95Ms: 650 },
      { host: 'beta.example', method: 'GET', path: '/health', line: 2, samples: 1, p95Ms: 12 },
    ]);
  });

  it('keeps global counts when the route budget is exceeded', () => {
    const agg = new CaddyAccessAggregator();
    for (let n = 0; n < 300; n++) {
      agg.add(parseCaddyAccessLine(caddyRow({ status: 503,
        request: { host: 'app.example', method: 'GET', uri: '/' + n } }), n + 1)!);
    }
    expect(agg.result()).toMatchObject({ requests: 300, latencySamples: 300, omittedRouteSamples: 44,
      statusFamilies: { '5xx': 300 } });
    expect(agg.result().slowRoutes).toHaveLength(12);
  });

  it('streams 50,000 requests with bounded preview and time buckets', async () => {
    const rows = Array.from({ length: 50_000 }, (_, i) => caddyRow({
      ts: 1700000000 + ((i + 123) % 50_000) * 60, status: i % 10 ? 200 : 503,
    })).join('\n');
    const result = await processLogFile(new File([rows], 'caddy.ndjson'));
    expect(result).toMatchObject({ parsedLines: 50_000, invalidLines: 0, truncatedEntries: true,
      caddyAccess: { requests: 50_000, statusFamilies: { '2xx': 45_000, '5xx': 5000 }, p95Ms: 125 } });
    expect(result.entries).toHaveLength(25);
    const bins = result.caddyAccess!.activity!.bins;
    expect(bins.length).toBeLessThanOrEqual(64);
    expect(bins.reduce((sum, bin) => sum + bin.counts['5xx'], 0)).toBe(5000);
  });
});

describe('Caddy diagnostic dimensions', () => {
  it('keeps exact bands, missing durations, and distinct domain error totals', () => {
    const agg = new CaddyAccessAggregator();
    const rows = [
      { duration: 0, status: 200 }, { duration: .1, status: 404 }, { duration: .101, status: 503 },
      { duration: .5, status: 200 }, { duration: .501, status: 200 }, { duration: 1, status: 500 },
      { duration: 1.001, status: 502 }, { duration: undefined, status: 200 },
      { duration: .2, status: 200, request: { host: 'beta.example', method: 'GET', uri: '/health' } },
    ];
    rows.forEach((row, i) => agg.add(parseCaddyAccessLine(caddyRow(row), i + 1)!));
    expect(agg.result()).toMatchObject({
      requests: 9, latencySamples: 8, latencyBands: { fast: 2, normal: 3, elevated: 2, slow: 1 },
      hosts: [
        { host: 'app.example', requests: 8, clientErrors: 1, serverErrors: 3, latencySamples: 7 },
        { host: 'beta.example', requests: 1, clientErrors: 0, serverErrors: 0, latencySamples: 1 },
      ],
    });
  });
  it('bounds host memory without losing global totals', () => {
    const agg = new CaddyAccessAggregator();
    for (let i = 1; i <= 160; i++) agg.add(parseCaddyAccessLine(caddyRow({
      status: 503, request: { host: 'host-' + i + '.example', method: 'GET', uri: '/health' },
    }), i)!);
    expect(agg.result()).toMatchObject({ requests: 160, omittedHostRequests: 32, statusFamilies: { '5xx': 160 } });
    expect(agg.result().hosts).toHaveLength(12);
  });
  it('represents no observations with null latency and zero counts', () => {
    expect(new CaddyAccessAggregator().result()).toMatchObject({ requests: 0, latencySamples: 0,
      p95Ms: null, hosts: [], slowRoutes: [], latencyBands: { fast: 0, normal: 0, elevated: 0, slow: 0 } });
  });
  it('uses the native import contract for empty and partially malformed files', async () => {
    await expect(processLogFile(new File([], 'empty.ndjson'))).rejects.toThrow();
    const result = await processLogFile(new File([Array(64).fill(caddyRow()).join('\n'), '\n{broken}'], 'caddy.ndjson'));
    expect(result).toMatchObject({ parsedLines: 64, invalidLines: 1,
      caddyAccess: { requests: 64, statusFamilies: { '4xx': 0, '5xx': 0 }, latencySamples: 64 } });
  });
});
it('filters Caddy incident peaks by UTC bucket and HTTP 5xx including fractional seconds', () => {
  const start = 1700000000000;
  const range = createHttp5xxPeakRange(start, start + 9999);
  const row = (ts: number, status: number) => parseCaddyAccessLine(caddyRow({ ts, status }), 1)!;
  expect(isWithinErrorPeak(row(1700000009.999, 503), range)).toBe(true);
  expect(isWithinErrorPeak(row(1700000010, 503), range)).toBe(false);
  expect(isWithinErrorPeak(row(1700000000, 200), range)).toBe(false);
});