import { scanMatches } from '../../editor/relatedIndex';
import { traefikAccessEditorAdapter } from '../../editor/adapters/traefikAccess.adapter';
import { describe, expect, it } from 'vitest';
import { traefikRow } from '../parsers/fixtures/traefikAccessFixture';
import { processLogFile } from '../processing/processLogFile';

describe('Traefik aggregate regressions', () => {
  it('handles 50,000 requests and retains full-file counts and the late original line', async () => {
    const n = 50_000;
    const good = traefikRow() + '\r\n';
    const last = traefikRow({ DownstreamStatus: 504, OriginStatus: 502, RequestPath: '/última?redact=demo', RetryAttempts: 1 });
    const blob = new File(['\uFEFF', good.repeat(n - 1), '\r\n', last], 'access.ndjson');
    const result = await processLogFile(blob, { maxStoredEntries: 3 });
    expect(result.entries).toHaveLength(3);
    expect(result.truncatedEntries).toBe(true);
    expect(result.traefikAccess).toMatchObject({
      requests: n, client5xx: 1, proxyOutcome5xx: 1, retriedRequests: 1,
      routes: [{ name: 'GET /última', failures: 1, line: n + 1 }],
      services: [{ name: 'api@docker', samples: n, p95MsUpperBound: 12.5 }],
    });
  });
  it('limits cardinality without silently changing global totals', async () => {
    const input = Array.from({ length: 270 }, (_, i) =>
      traefikRow({ DownstreamStatus: 503, ServiceName: 'service-' + i, RequestPath: '/route-' + i })).join('\n');
    const { traefikAccess } = await processLogFile(new File([input], 'access.log'));
    expect(traefikAccess).toMatchObject({ requests: 270, client5xx: 270, omittedServiceSamples: 14, omittedRouteFailures: 14 });
    expect(traefikAccess?.services).toHaveLength(12);
    expect(traefikAccess?.routes).toHaveLength(12);
  });
  it('uses the 95th order statistic and separates requests with no duration', async () => {
    const rows = [
      ...Array.from({ length: 19 }, () => traefikRow({ Duration: 12_500_000 })),
      traefikRow({ Duration: 700_000_000 }),
      traefikRow({ Duration: undefined }),
    ];
    const { traefikAccess } = await processLogFile(new File([rows.join('\n')], 'access.log'));
    expect(traefikAccess?.services).toEqual([{ name: 'api@docker', samples: 20, p95MsUpperBound: 20 }]);
  });
});

it('separates proxy and client outcomes, retries and exact normalized paths',async()=>{
 const rows=[traefikRow({DownstreamStatus:503,OriginStatus:0,RequestPath:'/api?private=1',RetryAttempts:1,RouterName:'a'}),
 traefikRow({DownstreamStatus:200,OriginStatus:502,RequestPath:'/api',RetryAttempts:0,RouterName:'a'}),
 traefikRow({DownstreamStatus:503,OriginStatus:undefined,RequestPath:'/api-other',RouterName:'b'}),
 'invalid'];
 const file=new File([rows.join('\n')],'access.ndjson');
 const result=await processLogFile(file);
 expect(result.invalidLines).toBe(1);
 expect(result.traefikAccess).toMatchObject({client5xx:2,proxyOutcome5xx:1,outcomes:{zero:{client5xx:1,other:0},missing:{client5xx:1,other:0},'5xx':{client5xx:0,other:1}}});
 expect(await scanMatches(file,{problem:null,text:'',filters:{originStatus:'zero',downstreamStatus:'5xx'}},traefikAccessEditorAdapter)).toEqual([1]);
 expect(await scanMatches(file,{problem:null,text:'',filters:{traefikRoute:'GET /api',downstreamStatus:'5xx'}},traefikAccessEditorAdapter)).toEqual([1]);
 expect(await scanMatches(file,{problem:null,text:'',filters:{traefikRecord:'retry',router:'a'}},traefikAccessEditorAdapter)).toEqual([1]);
});