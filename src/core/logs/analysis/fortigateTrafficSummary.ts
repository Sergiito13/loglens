import type { LogEntry } from '../parsers/types';
import { FORTIGATE_CATEGORIES, type FortigateCategory } from '../parsers/fortigateTraffic.parser';
export const FT_RANK_LIMIT=512;
export const FT_RANK_KEYS=['action','policy','source','destination','service','protocol','srcintf','dstintf'] as const;
export type FtRankKey=typeof FT_RANK_KEYS[number];
export const FT_COUNTERS=['sentBytes','receivedBytes','sentPackets','receivedPackets'] as const;
type Counter=typeof FT_COUNTERS[number];
export interface FtRank { name:string; count:number; denied:number; line:number }
export interface FortigateTrafficSummary {
 records:number; categories:Record<FortigateCategory,number>; utmBlocks:number; absoluteRecords:number; bytesRecords:number;
 counters:Record<Counter,{sum:string;samples:number}>;
 rankings:Record<FtRankKey,FtRank[]>; missing:Record<FtRankKey,number>; omitted:Record<FtRankKey,number>;
 deniedExamples:{line:number;source:string|null;destination:string|null;policy:string|null}[];
}
const init=<K extends string,V>(keys:readonly K[],fn:()=>V)=>Object.fromEntries(keys.map(k=>[k,fn()])) as Record<K,V>;
export class FortigateTrafficAggregator {
 private records=0; private absoluteRecords=0; private bytesRecords=0; private utmBlocks=0;
 private categories=init(FORTIGATE_CATEGORIES,()=>0);
 private counters=init(FT_COUNTERS,()=>({sum:0n,samples:0}));
 private rankings=init(FT_RANK_KEYS,()=>new Map<string,FtRank>());
 private missing=init(FT_RANK_KEYS,()=>0); private omitted=init(FT_RANK_KEYS,()=>0);
 private deniedExamples:FortigateTrafficSummary['deniedExamples']=[];
 add(entry:LogEntry){
  this.records++;
  const m=entry.metadata,category=FORTIGATE_CATEGORIES.includes(m.category as FortigateCategory)?m.category as FortigateCategory:'unknown';
  this.categories[category]++;
  if(m.absoluteTime===true)this.absoluteRecords++;
  if(m.utmAction==='block')this.utmBlocks++;
  if(typeof m.sentBytes==='string'||typeof m.receivedBytes==='string')this.bytesRecords++;
  for(const key of FT_COUNTERS){const v=m[key]; if(typeof v==='string'&&/^\d{1,20}$/u.test(v)){this.counters[key].sum+=BigInt(v);this.counters[key].samples++;}}
  for(const key of FT_RANK_KEYS){
   const v=m[key];if(typeof v!=='string'){this.missing[key]++;continue;}
   const map=this.rankings[key],item=map.get(v);
   if(item){item.count++;if(category==='denied')item.denied++;}
   else if(map.size<FT_RANK_LIMIT)map.set(v,{name:v,count:1,denied:category==='denied'?1:0,line:entry.lineNumber});
   else this.omitted[key]++;
  }
  if(category==='denied'){this.deniedExamples.push({line:entry.lineNumber,source:typeof m.source==='string'?m.source:null,destination:typeof m.destination==='string'?m.destination:null,policy:typeof m.policy==='string'?m.policy:null});if(this.deniedExamples.length>8)this.deniedExamples.shift();}
 }
 result():FortigateTrafficSummary{return {records:this.records,categories:{...this.categories},utmBlocks:this.utmBlocks,absoluteRecords:this.absoluteRecords,bytesRecords:this.bytesRecords,
 counters:Object.fromEntries(FT_COUNTERS.map(k=>[k,{sum:this.counters[k].sum.toString(),samples:this.counters[k].samples}])) as FortigateTrafficSummary['counters'],
 rankings:Object.fromEntries(FT_RANK_KEYS.map(k=>[k,[...this.rankings[k].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8).map(x=>({...x}))])) as FortigateTrafficSummary['rankings'],
 missing:{...this.missing},omitted:{...this.omitted},deniedExamples:this.deniedExamples.map(x=>({...x})),};}
}