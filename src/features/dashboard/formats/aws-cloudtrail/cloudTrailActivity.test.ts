import { expect,it } from 'vitest';
import { cloudTrailActivity } from './cloudTrailActivity';
import type { CloudTrailRow } from '../../../../core/logs/analysis/cloudTrailSummary';

const row=(timestamp:string,errorCode=''):CloudTrailRow=>({record:1,line:1,endLine:1,timestamp,service:'sample',action:'Read',identityType:'IAMUser',region:'fixture',errorCode});
it('keeps elapsed gaps and exact half-open buckets, independently counts errors',()=>{
  const rows=[row('2026-12-27T10:00:00Z','AccessDenied'),row('2026-12-27T10:05:00Z'),row('2026-12-27T12:00:00Z')];
  const all=cloudTrailActivity(rows);
  expect(all.length).toBeLessThanOrEqual(49);
  expect(all.reduce((sum,b)=>sum+b.events,0)).toBe(3);
  expect(all.reduce((sum,b)=>sum+b.errors,0)).toBe(1);
  expect(all.some(b=>b.events===0)).toBe(true);
  expect(cloudTrailActivity(rows,1).reduce((sum,b)=>sum+b.events,0)).toBe(1);
  expect(cloudTrailActivity([])).toEqual([]);
});
