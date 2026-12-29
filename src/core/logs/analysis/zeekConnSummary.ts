import type { LogEntry } from '../parsers/types';
import { LatencyHistogram } from './LatencyHistogram';
import { isIncomplete, ZEEK_CATEGORIES, type ZeekCategory } from '../parsers/zeekConn.parser';

export const ZEEK_RANK_LIMIT=512;
export interface ZeekRank { name:string; count:number; line:number }
type RankKey='state'|'protocol'|'service'|'originHost'|'responder'|'respPort';
type CountKey='origBytes'|'respBytes'|'origPackets'|'respPackets'|'missedBytes';
const countKeys:readonly CountKey[]=['origBytes','respBytes','origPackets','respPackets','missedBytes'];
const rankKeys:readonly RankKey[]=['state','protocol','service','originHost','responder','respPort'];
export interface ZeekCount { sum:string; samples:number }
export interface ZeekLongConnection { line:number; duration:number; origin:string; responder:string; uid:string }
export interface ZeekConnSummary {
  connections:number;
  incomplete:number;
  categories:Record<ZeekCategory,number>;
  counters:Record<CountKey,ZeekCount>;
  payloadRecords:number;
  packetRecords:number;
  durationSamples:number;
  p95Seconds:number|null;
  longest:ZeekLongConnection[];
  rankings:Record<RankKey,ZeekRank[]>;
  omitted:Record<RankKey,number>;
  missing:Record<RankKey,number>;
}
const initialise=<K extends string,V>(keys:readonly K[],create:()=>V)=>Object.fromEntries(keys.map(k=>[k,create()])) as Record<K,V>;
export class ZeekConnAggregator {
  private connections=0;
  private incomplete=0;
  private payloadRecords=0;
  private packetRecords=0;
  private readonly categories=initialise(ZEEK_CATEGORIES,()=>0);
  private readonly counters=initialise(countKeys,()=>({sum:0n,samples:0}));
  private readonly rankings=initialise(rankKeys,()=>new Map<string,ZeekRank>());
  private readonly omitted=initialise(rankKeys,()=>0);
  private readonly missing=initialise(rankKeys,()=>0);
  private readonly duration=new LatencyHistogram();
  private readonly longest:ZeekLongConnection[]=[];
  add(entry:LogEntry) {
    this.connections++;
    const m=entry.metadata;
    const category=ZEEK_CATEGORIES.includes(m.category as ZeekCategory)? m.category as ZeekCategory:'unknown';
    this.categories[category]++;
    if(isIncomplete(category))this.incomplete++;
    for(const key of countKeys){
      const value=m[key];
      if(typeof value==='number' && Number.isSafeInteger(value)&&value>=0){
        this.counters[key].sum+=BigInt(value);
        this.counters[key].samples++;
      }
    }
    if(typeof m.origBytes==='number'||typeof m.respBytes==='number')this.payloadRecords++;
    if(typeof m.origPackets==='number'||typeof m.respPackets==='number')this.packetRecords++;
    for(const key of rankKeys){
      const value=m[key];
      if(value===null||value===undefined){this.missing[key]++;continue;}
      const name=String(value),map=this.rankings[key],existing=map.get(name);
      if(existing)existing.count++;
      else if(map.size<ZEEK_RANK_LIMIT)map.set(name,{name,count:1,line:entry.lineNumber});
      else this.omitted[key]++;
    }
    if(typeof m.duration==='number' && Number.isFinite(m.duration)&&m.duration>=0){
      this.duration.add(m.duration*1000);
      const item={line:entry.lineNumber,duration:m.duration,origin:String(m.origin),responder:String(m.responder),uid:String(m.uid)};
      if(this.longest.length<6 || m.duration>this.longest.at(-1)!.duration){
        this.longest.push(item);
        this.longest.sort((a,b)=>b.duration-a.duration||a.line-b.line);
        if(this.longest.length>6)this.longest.pop();
      }
    }
  }
  result():ZeekConnSummary {
    const p95=this.duration.p95();
    return {
      connections:this.connections,incomplete:this.incomplete,categories:{...this.categories},
      counters:Object.fromEntries(countKeys.map(key=>[key,{sum:this.counters[key].sum.toString(),samples:this.counters[key].samples}])) as Record<CountKey,ZeekCount>,
      payloadRecords:this.payloadRecords,packetRecords:this.packetRecords,durationSamples:this.duration.samples,
      p95Seconds:p95===null?null:p95/1000,longest:this.longest.map(item=>({...item})),
      rankings:Object.fromEntries(rankKeys.map(key=>[key,[...this.rankings[key].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8).map(item=>({...item}))])) as Record<RankKey,ZeekRank[]>,
      omitted:{...this.omitted},missing:{...this.missing},
    };
  }
}
