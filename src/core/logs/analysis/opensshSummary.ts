import type { LogEntry } from '../parsers/types';
import type { SshEvent } from '../parsers/openssh.parser';
export interface SshGroup{name:string;count:number;firstLine:number}
class Ranking {
 private groups=new Map<string,SshGroup>();private omitted=0;
 add(value:unknown,line:number){
  if(value===null||value===undefined||value==='')return;
  const name=String(value),existing=this.groups.get(name);
  if(existing)existing.count++;
  else if(this.groups.size<500)this.groups.set(name,{name,count:1,firstLine:line});
  else this.omitted++;
 }
 result(){return {rows:[...this.groups.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine).slice(0,12),omitted:this.omitted};}
}
export class OpenSshAggregator {
 private records=0;
 private events:Record<SshEvent,number>={accepted:0,failed:0,invalid:0,closed:0,partial:0,postponed:0};
 private v4=0;private v6=0;private undated=0;private preauth=0;
 private groups={method:new Ranking(),source:new Ranking(),sourcePort:new Ranking(),user:new Ranking(),host:new Ranking()};
 private recent:Array<{line:number;event:SshEvent;sourceTime:string|null;source:string;sourcePort:number;user:string|null;method:string|null;preauth:boolean}>=[];
 add(entry:LogEntry){
  const m=entry.metadata,event=m.event as SshEvent;
  this.records++;this.events[event]++;
  if(m.ipVersion===4)this.v4++;else this.v6++;
  if(!entry.timestamp)this.undated++;
  if(m.preauth)this.preauth++;
  for(const [field,ranking] of Object.entries(this.groups))ranking.add(m[field],entry.lineNumber);
  this.recent.push({line:entry.lineNumber,event,sourceTime:typeof m.sourceTime==='string'?m.sourceTime:null,source:String(m.source),sourcePort:Number(m.sourcePort),user:typeof m.user==='string'?m.user:null,method:typeof m.method==='string'?m.method:null,preauth:Boolean(m.preauth)});
  if(this.recent.length>10)this.recent.shift();
 }
 result(){return {records:this.records,events:{...this.events},v4:this.v4,v6:this.v6,undated:this.undated,preauth:this.preauth,method:this.groups.method.result(),source:this.groups.source.result(),sourcePort:this.groups.sourcePort.result(),user:this.groups.user.result(),host:this.groups.host.result(),recent:[...this.recent].reverse()};}
}
export type OpenSshSummary=ReturnType<OpenSshAggregator['result']>;