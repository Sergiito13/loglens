import type { CloudTrailRow } from '../../../../core/logs/analysis/cloudTrailSummary';

export function cloudTrailActivity(rows: readonly CloudTrailRow[], hours?:number) {
  if (!rows.length) return [];
  let first = Infinity, last = -Infinity;
  for (const row of rows) {const time=Date.parse(row.timestamp);first=Math.min(first,time);last=Math.max(last,time);}
  if(hours!==undefined)first=Math.max(first,last-hours*3600000);
  const step=Math.max(60000,Math.ceil((last-first+1)/60000/48)*60000);
  const start=Math.floor(first/60000)*60000;
  const buckets=Array.from({length:Math.ceil((last-start+1)/step)},(_,i)=>({start:start+i*step,end:start+(i+1)*step,events:0,errors:0}));
  for(const row of rows){
    const time=Date.parse(row.timestamp);
    if(time<start)continue;
    const bucket=buckets[Math.floor((time-start)/step)];
    bucket.events++;bucket.errors+=Number(Boolean(row.errorCode));
  }
  return buckets;
}
