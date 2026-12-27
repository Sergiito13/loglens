import { LogTimeAggregator } from '../aggregation/LogTimeAggregator';
import type { DockerStreamSeries } from './dockerJsonSummary';
import type { LogTimeSeries } from '../processing/types';
import type { LogEntry } from '../parsers/types';

type Stream = 'stdout' | 'stderr';
export type CriGroup = { stream: Stream; line: number; lastLine: number; timestamp: string; utc: string; lastUtc: string; fragments: number; message: string; truncated: boolean; complete: boolean };
type Integrity = { complete: number; assembled: number; incomplete: number };
export interface CriSummary {
  physical: number; partialLines: number; complete: number; incomplete: number; assembled: number; stdout: number; stderr: number;
  temporal: { all: DockerStreamSeries; lastHour: DockerStreamSeries; lastSixHours: DockerStreamSeries; lastDay: DockerStreamSeries };
  recent: CriGroup[];
  integrity: Record<Stream, Integrity>;
}
const LIMIT = 512;
function streamSeries(series: LogTimeSeries): DockerStreamSeries {
  return {stepMs:series.stepMs,buckets:series.buckets.map(({time,counts})=>({time,stdout:counts.other,stderr:counts.warn}))};
}

/** Shared streaming sequence reader; at most one pending P group per stream. */
export class CriGroupReader {
  private readonly pending=new Map<Stream,CriGroup>();
  private readonly matching=new WeakSet<CriGroup>();
  private readonly onGroup:(group:CriGroup,matched:boolean)=>void;
  private readonly matchesLine:(entry:LogEntry)=>boolean;
  constructor(onGroup:(group:CriGroup,matched:boolean)=>void,matchesLine:(entry:LogEntry)=>boolean=()=>true){
    this.onGroup=onGroup;this.matchesLine=matchesLine;
  }
  add(entry:LogEntry) {
    const stream=entry.level as Stream;
    const partial=entry.metadata.tag==='P';
    const utcNano=String(entry.metadata.utcTimestampNano);
    let group=this.pending.get(stream);
    // Source order is authoritative but decreasing timestamps undermine continuity.
    if(group && utcNano<group.lastUtc){this.flush(stream);group=undefined;}
    if(!group) group={stream,line:entry.lineNumber,lastLine:entry.lineNumber,timestamp:String(entry.metadata.sourceTimestamp),
      utc:entry.timestamp!,lastUtc:utcNano,fragments:0,message:'',truncated:false,complete:false};
    group.lastLine=entry.lineNumber;
    group.lastUtc=utcNano;
    group.fragments++;
    if(this.matchesLine(entry))this.matching.add(group);
    const room=Math.max(0,LIMIT-group.message.length);
    group.message+=entry.message.slice(0,room);
    if(entry.message.length>room) group.truncated=true;
    if(partial){this.pending.set(stream,group);return;}
    this.pending.delete(stream);
    group.complete=true;
    this.onGroup(group,this.matching.has(group));
  }
  private flush(stream:Stream) {
    const group=this.pending.get(stream);
    if(group){this.onGroup(group,this.matching.has(group));this.pending.delete(stream);}
  }
  breakSequence(){this.flush('stdout');this.flush('stderr');}
}

/** Assemble only observed P...F sequences from the same stream and file. */
export class CriAggregator {
  private physical=0; private partialLines=0; private complete=0; private incomplete=0; private assembled=0;
  private stdout=0; private stderr=0;
  private readonly integrity:Record<Stream,Integrity>={stdout:{complete:0,assembled:0,incomplete:0},stderr:{complete:0,assembled:0,incomplete:0}};
  private readonly recent:CriGroup[]=[];
  private readonly time=new LogTimeAggregator();
  private readonly reader=new CriGroupReader(group=>this.remember(group));
  add(entry:LogEntry) {
    this.physical++;
    if(entry.metadata.tag==='P')this.partialLines++;
    this.reader.add(entry);
  }
  private remember(group:CriGroup) {
    const row=this.integrity[group.stream];
    if(group.complete){
      this.complete++;row.complete++;
      if(group.fragments>1){this.assembled++;row.assembled++;}
      if(group.stream==='stdout')this.stdout++;else this.stderr++;
      this.time.addTime(Date.parse(group.utc),group.stream==='stdout'?'other':'warn');
    }else{this.incomplete++;row.incomplete++;}
    this.recent.push(group);
    this.recent.sort((a,b)=>b.lastLine-a.lastLine);
    if(this.recent.length>10)this.recent.pop();
  }
  breakSequence(){this.reader.breakSequence();}
  result():CriSummary{
    this.breakSequence();
    const time=this.time.result();
    return {physical:this.physical,partialLines:this.partialLines,complete:this.complete,incomplete:this.incomplete,assembled:this.assembled,
      stdout:this.stdout,stderr:this.stderr,recent:this.recent,integrity:this.integrity,
      temporal:{all:streamSeries(time.all),lastHour:streamSeries(time.lastHour),lastSixHours:streamSeries(time.lastSixHours),lastDay:streamSeries(time.lastDay)}};
  }
}