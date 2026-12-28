import { expect,it } from 'vitest';
import { buildAuditActivityBuckets } from './auditActivityModel';

it('retains elapsed time gaps and counts, with exact half-open UTC intervals',()=>{
  const counts=(other:number)=>({error:0,warn:0,critical:0,other});
  const rows=buildAuditActivityBuckets({stepMs:1000,buckets:[{time:1000,counts:counts(2)},{time:3601000,counts:counts(3)}]});
  expect(rows.length).toBeLessThanOrEqual(64);
  expect(rows.reduce((sum,row)=>sum+row.count,0)).toBe(5);
  expect(rows.some(row=>row.count===0)).toBe(true);
  expect(rows.every((row,i)=>i===0||rows[i-1].end===row.start)).toBe(true);
  expect(rows.find(row=>row.start<=3601000&&row.end>3601000)?.count).toBe(3);
  expect(buildAuditActivityBuckets()).toEqual([]);
});
