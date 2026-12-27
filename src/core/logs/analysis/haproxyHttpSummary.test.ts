import { expect, it } from 'vitest';
import { HaproxyHttpAggregator } from './haproxyHttpSummary';
import { haproxyRows } from '../parsers/fixtures/haproxyHttpFixture';
import { parseHaproxyHttpLine } from '../parsers/haproxyHttp.parser';

it('counts response families, observed phase latency, queues and distinct backend/server identities', () => {
  const aggregate = new HaproxyHttpAggregator();
  haproxyRows.forEach((row, i) => aggregate.add(parseHaproxyHttpLine(row, i + 1)!));
  const result = aggregate.result();
  expect(result).toMatchObject({ requests: 4, client4xx: 2, server5xx: 1, noResponse: 0, queued: 2, retried: 1, partialActive: 1,
    statuses: { 200: 1, 400: 1, 404: 1, 503: 1 },
    phases: { queueMs: { samples: 3, maxMs: 100 }, connectMs: { samples: 3, maxMs: 3 },
      responseMs: { samples: 3, maxMs: 900 }, activeMs: { samples: 3, maxMs: 1004, p95MsUpperBound: 1004 } } });
  expect(result.servers[0]).toMatchObject({ backend: 'web', server: 'srv2', server5xx: 1, maxServerQueue: 2, maxBackendQueue: 3 });
  expect(result.latestFailures.map(x => x.line)).toEqual([4,3,2]);
  expect(result.servers.map(x => x.name)).toContain('static/srv1');
});

it('limits group retention without dropping whole-file totals', () => {
  const aggregate = new HaproxyHttpAggregator();
  for (let i=0; i<505; i++) {
    aggregate.add(parseHaproxyHttpLine(haproxyRows[0].replace('web/srv1', 'web/srv' + i), i+1)!);
  }
  expect(aggregate.result()).toMatchObject({ requests: 505, omitted: { servers: 5 } });
  expect(aggregate.result().servers).toHaveLength(12);
});
