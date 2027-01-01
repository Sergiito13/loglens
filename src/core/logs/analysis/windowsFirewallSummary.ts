import type {LogEntry} from '../parsers/types';
import {windowsFirewallActions,type WindowsFirewallAction} from '../parsers/windowsFirewall.parser';
export const wfRankKeys=['protocol','direction','source','destination','destinationPort'] as const;
export type WfRankKey=typeof wfRankKeys[number];
export type WfRank={name:string;count:number;line:number};
export interface WindowsFirewallSummary {
  records:number; actions:Record<WindowsFirewallAction,number>; sizeSamples:number; sizeSum:string;
  rankings:Record<WfRankKey,WfRank[]>; missing:Record<WfRankKey,number>; omitted:Record<WfRankKey,number>;
  latestDrops:{line:number;source:string;destination:string;protocol:string;timestamp:string|null}[];
}
const init=<K extends string,V>(keys:readonly K[],fn:()=>V)=>Object.fromEntries(keys.map(k=>[k,fn()])) as Record<K,V>;
export class WindowsFirewallAggregator {
  private records=0;
  private actions=init(windowsFirewallActions,()=>0);
  private sizeSamples=0;
  private sizeSum=0n;
  private ranks=init(wfRankKeys,()=>new Map<string,WfRank>());
  private missing=init(wfRankKeys,()=>0);
  private omitted=init(wfRankKeys,()=>0);
  private latestDrops:WindowsFirewallSummary['latestDrops']=[];
  add(entry:LogEntry){
    this.records++;
    const m=entry.metadata, action=windowsFirewallActions.includes(m.category as WindowsFirewallAction)?m.category as WindowsFirewallAction:'unknown';
    this.actions[action]++;
    if(typeof m.size==='number'&&Number.isSafeInteger(m.size)&&m.size>=0){this.sizeSamples++;this.sizeSum+=BigInt(m.size);}
    for(const key of wfRankKeys){const value=m[key];if(value===null||value===undefined){this.missing[key]++;continue;}const name=String(value),map=this.ranks[key],old=map.get(name);
      if(old)old.count++;else if(map.size<512)map.set(name,{name,count:1,line:entry.lineNumber});else this.omitted[key]++;}
    if(action==='drop'){this.latestDrops.unshift({line:entry.lineNumber,source:String(m.source),destination:String(m.destination),protocol:String(m.protocol),timestamp:entry.timestamp});if(this.latestDrops.length>10)this.latestDrops.pop();}
  }
  result():WindowsFirewallSummary{return {records:this.records,actions:{...this.actions},sizeSamples:this.sizeSamples,sizeSum:String(this.sizeSum),
    rankings:Object.fromEntries(wfRankKeys.map(k=>[k,[...this.ranks[k].values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,8).map(r=>({...r}))])) as WindowsFirewallSummary['rankings'],missing:{...this.missing},omitted:{...this.omitted},latestDrops:this.latestDrops.map(r=>({...r}))};}
}
