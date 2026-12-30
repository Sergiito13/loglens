import type { LogTimeSeries } from '../../../../core/logs/processing/types';

/** Fixed-width elapsed UTC intervals, including gaps, from the streaming worker. */
export function buildEveActivity(series?:LogTimeSeries) {
  const buckets=series?.buckets??[];
  if(!series||!buckets.length||series.stepMs<=0)return [];
  const start=buckets[0].time,span=buckets.at(-1)!.time-start+series.stepMs;
  const width=Math.max(series.stepMs,Math.ceil(span/series.stepMs/64)*series.stepMs);
  const rows=Array.from({length:Math.ceil(span/width)},(_,i)=>({start:start+i*width,end:start+(i+1)*width,priorityOne:0,alerts:0,other:0}));
  for(const bucket of buckets) {
    const row=rows[Math.floor((bucket.time-start)/width)];
    row.priorityOne+=bucket.counts.critical;
    row.alerts+=bucket.counts.warn;
    row.other+=bucket.counts.other;
  }
  return rows;
}
