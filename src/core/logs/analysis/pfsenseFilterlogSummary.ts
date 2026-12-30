import type { LogEntry } from '../parsers/types';
import type { FirewallAction } from '../parsers/pfsenseFilterlog.parser';

export const firewallActions = ['pass','block','reject','unknown'] as const;
type ActionCounts = Record<FirewallAction,number>;
const zero = ():ActionCounts => ({pass:0,block:0,reject:0,unknown:0});
export interface FirewallGroup { name:string; count:number; denied:number; firstLine:number }
export interface FirewallEvent {
  line:number; action:FirewallAction; sourceTime:string|null; iface:string; direction:string;
  protocol:string; source:string; destination:string; sourcePort:number|null; destinationPort:number|null; tracker:string;
}
const MAX_GROUPS=500, MAX_ROWS=8, MAX_BUCKETS=48;
const denied=(action:FirewallAction)=>action==='block'||action==='reject';

class Ranking {
  private groups = new Map<string,FirewallGroup>();
  omitted=0;
  add(name:string, entry:LogEntry, action:FirewallAction) {
    const group=this.groups.get(name);
    if(group) {group.count++;group.denied+=Number(denied(action));}
    else if(this.groups.size<MAX_GROUPS) this.groups.set(name,{name,count:1,denied:Number(denied(action)),firstLine:entry.lineNumber});
    else this.omitted++;
  }
  finish() {
    return { rows:[...this.groups.values()].sort((a,b)=>b.denied-a.denied||b.count-a.count||a.firstLine-b.firstLine).slice(0,MAX_ROWS), omitted:this.omitted };
  }
}

class FirewallTrend {
  private stepMs=60000;
  private first=Infinity;
  private last=-Infinity;
  private buckets=new Map<number,ActionCounts>();
  private bucket(time:number) { return Math.floor(time/this.stepMs)*this.stepMs; }
  add(time:number,action:FirewallAction) {
    if(!Number.isFinite(time))return;
    this.first=Math.min(time,this.first);this.last=Math.max(time,this.last);
    const previous=this.stepMs;
    while ((this.bucket(this.last)-this.bucket(this.first))/this.stepMs>=MAX_BUCKETS) this.stepMs*=2;
    if(previous!==this.stepMs) {
      const rebinned=new Map<number,ActionCounts>();
      for(const [time,counts] of this.buckets) {
        const key=this.bucket(time), next=rebinned.get(key)??zero();
        for(const a of firewallActions) next[a]+=counts[a];
        rebinned.set(key,next);
      }
      this.buckets=rebinned;
    }
    const key=this.bucket(time), counts=this.buckets.get(key)??zero();
    counts[action]++;
    this.buckets.set(key,counts);
  }
  finish() {
    if(!this.buckets.size)return null;
    const start=this.bucket(this.first),end=this.bucket(this.last);
    return {stepMs:this.stepMs,buckets:Array.from({length:(end-start)/this.stepMs+1},(_,i)=>{
      const time=start+i*this.stepMs;
      return {time,counts:this.buckets.get(time)??zero()};
    })};
  }
}

/** Counts over the entire stream, bounded distinct keys. No payload contents
 * retained in ranking/event projections; all addresses stay inside the app. */
export class PfsenseFilterlogAggregator {
  private records=0;
  private actions=zero();
  private v4=0;
  private v6=0;
  private undated=0;
  private groups={tracker:new Ranking(),iface:new Ranking(),direction:new Ranking(),protocol:new Ranking(),source:new Ranking(),destination:new Ranking(),destinationPort:new Ranking(),reason:new Ranking()};
  private trend=new FirewallTrend();
  private latestDenied:FirewallEvent[]=[];
  add(entry:LogEntry) {
    const m=entry.metadata, action=m.action as FirewallAction;
    this.records++;
    this.actions[action]++;
    if(m.ipVersion===4)this.v4++;else this.v6++;
    if(entry.timestamp)this.trend.add(Date.parse(entry.timestamp),action);else this.undated++;
    for(const [field,ranking] of Object.entries(this.groups)) {
      if(m[field]!==null&&m[field]!==undefined&&m[field]!=='') ranking.add(String(m[field]),entry,action);
    }
    if(denied(action)) {
      this.latestDenied.push({line:entry.lineNumber,action,sourceTime:typeof m.sourceTime==='string'?m.sourceTime:null,
        iface:String(m.iface),direction:String(m.direction),protocol:String(m.protocol),source:String(m.source),destination:String(m.destination),
        sourcePort:typeof m.sourcePort==='number'?m.sourcePort:null,destinationPort:typeof m.destinationPort==='number'?m.destinationPort:null,tracker:String(m.tracker)});
      if(this.latestDenied.length>8)this.latestDenied.shift();
    }
  }
  result() {
    return {records:this.records,actions:{...this.actions},v4:this.v4,v6:this.v6,undated:this.undated,trend:this.trend.finish(),
      tracker:this.groups.tracker.finish(),iface:this.groups.iface.finish(),direction:this.groups.direction.finish(),
      protocol:this.groups.protocol.finish(),source:this.groups.source.finish(),destination:this.groups.destination.finish(),
      destinationPort:this.groups.destinationPort.finish(),reason:this.groups.reason.finish(),latestDenied:[...this.latestDenied].reverse()};
  }
}
export type PfsenseFilterlogSummary = ReturnType<PfsenseFilterlogAggregator['result']>;
