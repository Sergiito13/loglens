import type { LogEntry } from '../parsers/types';
import { modsecRules,modsecSeverity } from '../parsers/modsecurity.parser';
export interface ModsecurityRank { rows:{name:string;count:number;firstLine:number}[];omitted:number }
class Ranking {
  private groups=new Map<string,{name:string;count:number;firstLine:number}>();
  private omitted=0;
  add(value:unknown,line:number) {
    if(typeof value!=='string' && typeof value!=='number')return;
    const name=String(value), current=this.groups.get(name);
    if(current)current.count++;
    else if(this.groups.size<500)this.groups.set(name,{name,count:1,firstLine:line});
    else this.omitted++;
  }
  result():ModsecurityRank{return {rows:[...this.groups.values()].sort((a,b)=>b.count-a.count||a.firstLine-b.firstLine).slice(0,8),omitted:this.omitted};}
}
export interface ModsecuritySummary {
  transactions:number; withMessages:number; messages:number; messageUnknown:number;
  interrupted:number; interruptionUnknown:number;
  rules:ModsecurityRank; severities:ModsecurityRank; sources:ModsecurityRank; methods:ModsecurityRank; statuses:ModsecurityRank;
  recent:{line:number;timestamp:string|null;messages:number|null;interrupted:boolean|null}[];
}
export class ModsecurityAggregator {
  private transactions=0;private withMessages=0;private messages=0;private messageUnknown=0;
  private interrupted=0;private interruptionUnknown=0;
  private rules=new Ranking();private severities=new Ranking();private sources=new Ranking();private methods=new Ranking();private statuses=new Ranking();
  private recent:ModsecuritySummary['recent']=[];
  add(entry:LogEntry) {
    this.transactions++;
    const m=entry.metadata, count=typeof m.messageCount==='number'?m.messageCount:null;
    if(count===null)this.messageUnknown++;
    else {this.messages+=count;if(count>0)this.withMessages++;}
    if(m.interrupted===true)this.interrupted++;
    if(typeof m.interrupted!=='boolean')this.interruptionUnknown++;
    for(const severity of modsecSeverity(entry))this.severities.add(severity,entry.lineNumber);
    for(const rule of modsecRules(entry))this.rules.add(rule,entry.lineNumber);
    this.sources.add(m.clientIp,entry.lineNumber);this.methods.add(m.method,entry.lineNumber);this.statuses.add(m.status,entry.lineNumber);
    this.recent.unshift({line:entry.lineNumber,timestamp:entry.timestamp,messages:count,interrupted:typeof m.interrupted==='boolean'?m.interrupted:null});
    if(this.recent.length>10)this.recent.pop();
  }
  result():ModsecuritySummary{return {transactions:this.transactions,withMessages:this.withMessages,messages:this.messages,messageUnknown:this.messageUnknown,interrupted:this.interrupted,interruptionUnknown:this.interruptionUnknown,rules:this.rules.result(),severities:this.severities.result(),sources:this.sources.result(),methods:this.methods.result(),statuses:this.statuses.result(),recent:[...this.recent]};}
}
