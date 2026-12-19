import { describe, expect, it } from 'vitest';
import { scanMatches } from '../../editor/relatedIndex';
import { httpAccessEditorAdapter } from '../../editor/adapters/httpAccess.adapter';
import { parseHttpAccessLine } from '../parsers/httpAccess.parser';
import { HttpAccessAggregator } from './httpAccessSummary';
import { HTTP_STATUS_FAMILIES, httpReferrerLabel } from './httpAccessOverview';

const row = (method: string, path: string, status: number, bytes: number | '-', referer?: string, date = '19/Dec/2026:10:00:00 +0000') =>
  '192.0.2.7 - - [' + date + '] "' + method + ' ' + path + ' HTTP/1.1" ' + status + ' ' + bytes +
  (referer === undefined ? '' : ' "' + referer + '" "Test browser"');

function aggregate(lines: string[]) {
  const aggregate = new HttpAccessAggregator();
  lines.forEach((value, i) => aggregate.add(parseHttpAccessLine(value, i + 1)!));
  return aggregate.result();
}

describe('HTTP dashboard overview', () => {
  it('uses the entire log and never invents response bytes or a Common referer', () => {
    const s = aggregate([
      row('POST', '/orders?id=1', 503, 35),
      row('POST', '/orders?id=2', 200, 0),
      row('POST', '/orders', 404, '-', 'https://user:pass@example.test/help?token=hidden#frag'),
      row('POST', 'https://example.test/orders', 404, 5, 'http://example.test/help?other=1'),
      row('GET', '/orders', 404, '-', '-'),
      row('GET', '/orders', 404, '-'),
      row('GET', '/other', 404, 10, 'about:blank'),
    ]);
    expect(s.overview.bytes).toEqual({ recorded: 4, total: 50 });
    expect(s.overview.serverRoutes).toEqual({ kind: 'exact', rows: [
      { method: 'POST', path: '/orders', requests: 4, clientErrors: 2, serverErrors: 1, notFound: 2 },
    ] });
    expect(s.overview.notFoundRoutes.kind === 'exact' && s.overview.notFoundRoutes.rows.map((r) => [r.method, r.path, r.notFound])).toEqual([
      ['GET', '/orders', 2], ['POST', '/orders', 2], ['GET', '/other', 1],
    ].sort((a,b) => Number(b[2]) - Number(a[2]) || String(a[1]).localeCompare(String(b[1])) || String(a[0]).localeCompare(String(b[0]))));
    expect(s.overview.referrers).toEqual({
      kind: 'exact', rows: [{ label: 'example.test/help', count: 2 }], combined404: 4, undeclared: 1, unsupported: 1,
    });
    expect(aggregate([row('GET', '/', 200, '-')]).overview.bytes.recorded).toBe(0);
    expect(httpReferrerLabel('javascript:alert(1)')).toBeNull();
  });

  it('uses at most 64 UTC buckets, including gaps and out-of-order imports, without losing counts', () => {
    const s = aggregate([
      row('GET', '/a', 504, 1, undefined, '19/Dec/2026:11:00:00 +0100'),
      row('GET', '/b', 201, 1, undefined, '19/Dec/2026:10:00:01 +0000'),
      row('GET', '/c', 501, 1, undefined, '19/Dec/2026:10:00:00 +0000'),
      row('GET', '/d', 101, 1, undefined, '17/Dec/2026:12:10:12 -0330'),
      row('GET', '/e', 403, 1, undefined, '19/Dec/2026:12:32:00 +0100'),
    ]);
    const activity = s.overview.activity!;
    expect(activity.bins.length).toBeLessThanOrEqual(64);
    expect(activity.bins.some((bin) => HTTP_STATUS_FAMILIES.every((id) => !bin.counts[id]))).toBe(true);
    for (const id of HTTP_STATUS_FAMILIES) {
      expect(activity.bins.reduce((total, bin) => total + bin.counts[id], 0)).toEqual(s.statusFamilies[id]);
    }
    expect(activity.bins.find((bin) => bin.counts['5xx'] === 2)?.first5xxLine).toBe(1);
    expect(s.firstTime).toBe(Date.parse('2026-12-17T15:40:12Z'));
  });

  it('opens the exact method, normalized path and status without matching a similar route', async () => {
    const file = new Blob([[
      row('POST', '/orders-extra', 503, 1),
      row('POST', '/orders?x=1', 503, 1),
      row('GET', '/orders', 503, 1),
      row('POST', '/orders', 404, 1),
      row('POST', 'https://example.test/orders?x=2', 505, 1),
    ].join('\n')]);
    expect(await scanMatches(file, { text: '', problem: null, filters: { method: 'POST', path: '/orders', status: '5xx' } }, httpAccessEditorAdapter))
      .toEqual([2, 5]);
  });

  it('does not present partial rankings as exact when either group budget is exceeded', () => {
    const s = aggregate(Array.from({ length: 4_110 }, (_, i) =>
      row('GET', '/route/' + i, 404, 1, 'https://example.test/ref/' + i),
    ));
    expect(s.overview.notFoundRoutes).toEqual({ kind: 'limit' });
    expect(s.overview.referrers).toEqual({ kind: 'limit', combined404: 4_110, undeclared: 0, unsupported: 0 });
    expect(s.statusCounts[404]).toBe(4_110);
  });
});
