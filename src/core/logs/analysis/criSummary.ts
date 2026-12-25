import { LogTimeAggregator } from '../aggregation/LogTimeAggregator';
import type { DockerStreamSeries } from './dockerJsonSummary';
import type { LogTimeSeries } from '../processing/types';
import type { LogEntry } from '../parsers/types';

type Stream = 'stdout' | 'stderr';
type Group = { stream: Stream; line: number; lastLine: number; timestamp: string; utc: string; lastUtc: string; fragments: number; message: string; truncated: boolean; complete: boolean };
export interface CriSummary {
  physical: number; partialLines: number; complete: number; incomplete: number; assembled: number; stdout: number; stderr: number;
  temporal: { all: DockerStreamSeries; lastHour: DockerStreamSeries; lastSixHours: DockerStreamSeries; lastDay: DockerStreamSeries };
  recent: Group[];
}
const LIMIT = 512;
function streamSeries(series: LogTimeSeries): DockerStreamSeries {
  return {stepMs:series.stepMs,buckets:series.buckets.map(({time,counts})=>({time,stdout:counts.other,stderr:counts.warn}))};
}
/** Assemble only observed P...F sequences from the same stream and file. A gap flushes pending fragments. */
export class CriAggregator {
  private physical=0; private partialLines=0; private complete=0; private incomplete=0; private assembled=0;
  private stdout=0; private stderr=0;
  private readonly pending=new Map<Stream,Group>();
  private readonly recent:Group[]=[];
  private readonly time=new LogTimeAggregator();
  add(entry:LogEntry) {
    this.physical++;
    const stream=entry.level as Stream;
    const partial=entry.metadata.tag==='P';
    const utcNano=String(entry.metadata.utcTimestampNano);
    if(partial) this.partialLines++;
    let group=this.pending.get(stream);
    // Source order is authoritative but decreasing timestamps undermine continuity.
    if(group && utcNano<group.lastUtc){this.flush(stream);group=undefined;}
    if(!group) group={stream,line:entry.lineNumber,lastLine:entry.lineNumber,timestamp:String(entry.metadata.sourceTimestamp),
      utc:entry.timestamp!,lastUtc:utcNano,fragments:0,message:'',truncated:false,complete:false};
    group.lastLine=entry.lineNumber;
    group.lastUtc=utcNano;
    group.fragments++;
    const room=Math.max(0,LIMIT-group.message.length);
    group.message+=entry.message.slice(0,room);
    if(entry.message.length>room) group.truncated=true;
    if(partial){this.pending.set(stream,group);return;}
    this.pending.delete(stream);
    group.complete=true;
    this.complete++;
    if(group.fragments>1) this.assembled++;
    if(stream==='stdout')this.stdout++; else this.stderr++;
    this.time.addTime(Date.parse(group.utc),stream==='stdout'?'other':'warn');
    this.remember(group);
  }
  private remember(group:Group) {
    this.recent.push(group);
    this.recent.sort((a,b)=>b.lastLine-a.lastLine);
    if(this.recent.length>10)this.recent.pop();
  }
  private flush(stream:Stream) {
    const group=this.pending.get(stream);
    if(group){this.incomplete++;this.remember(group);this.pending.delete(stream);}
  }
  breakSequence(){this.flush('stdout');this.flush('stderr');}
  result():CriSummary{
    this.breakSequence();
    const time=this.time.result();
    return {physical:this.physical,partialLines:this.partialLines,complete:this.complete,incomplete:this.incomplete,assembled:this.assembled,
      stdout:this.stdout,stderr:this.stderr,recent:this.recent,
      temporal:{all:streamSeries(time.all),lastHour:streamSeries(time.lastHour),lastSixHours:streamSeries(time.lastSixHours),lastDay:streamSeries(time.lastDay)}};
  }
}
