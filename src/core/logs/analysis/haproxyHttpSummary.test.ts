import { scanMatches } from '../../editor/relatedIndex';
import { haproxyHttpEditorAdapter } from '../../editor/adapters/haproxyHttp.adapter';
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

it('filters queue, partial timing and phase evidence without assuming server timezone',async()=>{
 const good='192.0.2.1:12345 [27/Dec/2026:06:00:00.001] front web/srv1 0/0/1/5/6 200 100 - - ---- 1/1/1/1/0 0/0 "GET / HTTP/1.1"';
 const bad='192.0.2.1:12345 [27/Dec/2026:06:00:00.900] front web/srv2 1/7/-1/-1/+20 503 100 - - sH-- 1/1/1/1/1 2/3 "GET /api HTTP/1.1"';
 const file=new Blob([good+'\n'+bad+'\nbroken']);
 const query={problem:null,text:'',filters:{haproxyRecord:'queued'}};
 expect(await scanMatches(file,query,haproxyHttpEditorAdapter)).toEqual([2]);
 expect(await scanMatches(file,{...query,filters:{haproxyPhase:'activeMs'}},haproxyHttpEditorAdapter)).toEqual([1]);
 expect(await scanMatches(file,{...query,filters:{haproxyRecord:'partial'}},haproxyHttpEditorAdapter)).toEqual([2]);
 const t=Date.parse('2026-12-27T06:00:00Z');
 expect(await scanMatches(file,{...query,filters:{haproxyWindow:t+':'+(t+1000)}},haproxyHttpEditorAdapter)).toEqual([2]);
});