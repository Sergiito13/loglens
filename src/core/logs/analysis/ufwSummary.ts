import type { LogEntry } from '../parsers/types';
import type { UfwAction } from '../parsers/ufw.parser';
export interface UfwGroup {name:string;count:number;firstLine:number}
class Ranking {
  private groups=new Map<string,UfwGroup>();
  private omitted=0;
  add(value:unknown,line:number){
    if(value===null||value===undefined||value==='')return;
    const name=String(value), existing=this.groups.get(name);
    if(existing)existing.count++;
    else if(this.groups.size<500)this.groups.set(name,{name,count:1,firstLine:line});
    else this.omitted++;
  }
  result(){return {rows:[...this.groups.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine).slice(0,12),omitted:this.omitted};}
}
export class UfwAggregator {
  private records=0;
  private actions:Record<UfwAction,number>={block:0,allow:0,audit:0};
  private v4=0;
  private v6=0;
  private undated=0;
  private groups={protocol:new Ranking(),destinationPort:new Ranking(),inInterface:new Ranking(),outInterface:new Ranking(),source:new Ranking(),destination:new Ranking()};
  private recent:Array<{line:number;action:UfwAction;sourceTime:string|null;source:string;destination:string;protocol:string;destinationPort:number|null}>=[];
  add(entry:LogEntry){
    const m=entry.metadata,action=m.action as UfwAction;
    this.records++; this.actions[action]++;
    if(m.ipVersion===4)this.v4++;else this.v6++;
    if(!entry.timestamp)this.undated++;
    for(const [field,ranking] of Object.entries(this.groups))ranking.add(m[field],entry.lineNumber);
    this.recent.push({line:entry.lineNumber,action,sourceTime:typeof m.sourceTime==='string'?m.sourceTime:null,source:String(m.source),destination:String(m.destination),protocol:String(m.protocol),destinationPort:typeof m.destinationPort==='number'?m.destinationPort:null});
    if(this.recent.length>10)this.recent.shift();
  }
  result(){return {records:this.records,actions:{...this.actions},v4:this.v4,v6:this.v6,undated:this.undated,
    protocol:this.groups.protocol.result(),destinationPort:this.groups.destinationPort.result(),inInterface:this.groups.inInterface.result(),
    outInterface:this.groups.outInterface.result(),source:this.groups.source.result(),destination:this.groups.destination.result(),recent:[...this.recent].reverse()};}
}
export type UfwSummary=ReturnType<UfwAggregator['result']>;
