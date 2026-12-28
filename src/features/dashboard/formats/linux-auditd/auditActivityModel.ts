import type { LogTimeSeries } from '../../../../core/logs/processing/types';

/** Preserve empty elapsed intervals; sparse worker buckets must not appear adjacent. */
export function buildAuditActivityBuckets(series?:LogTimeSeries) {
  const buckets=series?.buckets??[];
  if(!series||!buckets.length||series.stepMs<=0)return [];
  const start=buckets[0].time,span=buckets.at(-1)!.time-start+series.stepMs;
  const width=Math.max(series.stepMs,Math.ceil(span/series.stepMs/64)*series.stepMs);
  const rows=Array.from({length:Math.ceil(span/width)},(_,index)=>({start:start+index*width,end:start+(index+1)*width,count:0}));
  for(const bucket of buckets)rows[Math.floor((bucket.time-start)/width)].count+=bucket.counts.other;
  return rows;
}
