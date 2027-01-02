import type { LogEntry } from '../parsers/types';
import { squidHasTag } from '../parsers/squid.parser';

export interface SquidGroup {name:string; count:number; firstLine:number}
class Ranking {
  private groups = new Map<string,SquidGroup>();
  private omitted = 0;
  add(value:unknown,line:number) {
    if(value===null||value===undefined||value==='') return;
    const name=String(value), group=this.groups.get(name);
    if(group) group.count++;
    else if(this.groups.size<500) this.groups.set(name,{name,count:1,firstLine:line});
    else this.omitted++;
  }
  result(){return { rows:[...this.groups.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine).slice(0,12), omitted:this.omitted };}
}
export class SquidAggregator {
  private records=0;
  private bytes=0n;
  private elapsed=0n;
  private maxMs=0;
  private hits=0;
  private misses=0;
  private denied=0;
  private status4xx=0;
  private status5xx=0;
  private statusUnknown=0;
  private statusOther=0;
  private groups={resultTag:new Ranking(),status:new Ranking(),method:new Ranking(),client:new Ranking(),hierarchy:new Ranking(),mediaType:new Ranking()};
  private recent:Array<{line:number;timestamp:string|null;resultTag:string;status:number;elapsedMs:number;bytes:number;method:string;client:string|null}>=[];
  add(entry:LogEntry) {
    const m=entry.metadata, tag=String(m.resultTag), status=Number(m.status), elapsedMs=Number(m.elapsedMs), bytes=Number(m.bytes);
    this.records++;
    this.bytes+=BigInt(bytes);
    this.elapsed+=BigInt(elapsedMs);
    this.maxMs=Math.max(this.maxMs,elapsedMs);
    if(squidHasTag(tag,'HIT')) this.hits++;
    if(squidHasTag(tag,'MISS')) this.misses++;
    if(squidHasTag(tag,'DENIED')) this.denied++;
    if(status===0) this.statusUnknown++;
    else if(status>=400&&status<500) this.status4xx++;
    else if(status>=500&&status<600) this.status5xx++;
    else if(status>=600) this.statusOther++;
    for(const [field,ranking] of Object.entries(this.groups))ranking.add(m[field],entry.lineNumber);
    this.recent.push({line:entry.lineNumber,timestamp:entry.timestamp,resultTag:tag,status,elapsedMs,bytes,method:String(m.method),client:typeof m.client==='string'?m.client:null});
    if(this.recent.length>10) this.recent.shift();
  }
  result(){return {records:this.records,bytes:this.bytes.toString(),avgMs:this.records?Number(this.elapsed/BigInt(this.records)):0,maxMs:this.maxMs,
    hits:this.hits,misses:this.misses,denied:this.denied,status4xx:this.status4xx,status5xx:this.status5xx,statusUnknown:this.statusUnknown,statusOther:this.statusOther,
    resultTag:this.groups.resultTag.result(),status:this.groups.status.result(),method:this.groups.method.result(),client:this.groups.client.result(),
    hierarchy:this.groups.hierarchy.result(),mediaType:this.groups.mediaType.result(),recent:[...this.recent].reverse()};}
}
export type SquidSummary=ReturnType<SquidAggregator['result']>;
