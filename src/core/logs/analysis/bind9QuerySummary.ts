import type { LogEntry } from '../parsers/types';
export const bindRankKeys=['recordType','domain','client','destination'] as const;
type Key=typeof bindRankKeys[number];
type Row={name:string;count:number;line:number};
const init=<V>(make:()=>V)=>Object.fromEntries(bindRankKeys.map(k=>[k,make()])) as Record<Key,V>;
export interface Bind9QuerySummary {
  records:number; tcp:number; recursionDesired:number; ecs:number; dated:number; explicitZone:number;
  rankings:Record<Key,Row[]>; omitted:Record<Key,number>;
}
export class Bind9QueryAggregator{
  private records=0;
  private tcp=0;
  private recursionDesired=0;
  private ecs=0;
  private dated=0;
  private explicitZone=0;
  private ranks=init(()=>new Map<string,Row>());
  private omitted=init(()=>0);
  add(entry:LogEntry){
    this.records++;
    if(entry.metadata.tcp)this.tcp++;
    if(entry.metadata.recursionDesired)this.recursionDesired++;
    if(entry.metadata.ecs)this.ecs++;
    if(entry.timestamp)this.dated++;
    if(entry.metadata.explicitZone)this.explicitZone++;
    for(const key of bindRankKeys){
      const name=String(entry.metadata[key]),map=this.ranks[key],previous=map.get(name);
      if(previous)previous.count++;else if(map.size<512)map.set(name,{name,count:1,line:entry.lineNumber});
      else this.omitted[key]++;
    }
  }
  result():Bind9QuerySummary{
    return {records:this.records,tcp:this.tcp,recursionDesired:this.recursionDesired,ecs:this.ecs,dated:this.dated,explicitZone:this.explicitZone,omitted:{...this.omitted},
      rankings:Object.fromEntries(bindRankKeys.map(k=>[k,[...this.ranks[k].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8).map(r=>({...r}))])) as Bind9QuerySummary['rankings']};
  }
}
