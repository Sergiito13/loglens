import { describe, expect, it } from 'vitest';
import { caddyRow } from '../parsers/fixtures/caddyAccessFixture';
import { parseCaddyAccessLine } from '../parsers/caddyAccess.parser';
import { processLogFile } from '../processing/processLogFile';
import { CaddyAccessAggregator } from './caddyAccessSummary';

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
