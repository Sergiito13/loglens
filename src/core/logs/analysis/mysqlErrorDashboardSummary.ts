import type { LogEntry } from '../parsers/types';
import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';

const MAX_GROUPS = 512;
const MAX_VISIBLE = 10;
const MAX_RECENT = 6;

export interface MysqlIncidentGroup {name:string;errors:number;warnings:number;firstLine:number}
export interface MysqlDiagnosticGroup {level:'Error'|'Warning';code:string;subsystem:string;count:number;line:number;message:string}
export function mysqlIncidentWindow(value:string){
  const match=/^(-?\d{1,15}):(-?\d{1,15})$/u.exec(value);
  if(!match)return null;
  const start=Number(match[1]),end=Number(match[2]);
  return end>start?{start,end}:null;
}
export interface MysqlErrorRank {
  groups: { name: string; count: number }[];
  omittedEvents: number;
}

export interface MysqlErrorDashboardSummary {
  errors: number;
  systems: number;
  notes: number;
  subsystemIncidents: MysqlIncidentGroup[];
  threads: MysqlIncidentGroup[];
  diagnostics: MysqlDiagnosticGroup[];
  omittedIncidentGroups: number;
  omittedThreadGroups: number;
  omittedDiagnostics: number;
  recentSystems: Array<{line:number;code:string;subsystem:string;message:string;timestamp:string}>;
  warnings: number;
  codes: MysqlErrorRank;
  subsystems: MysqlErrorRank;
  trend: ErrorWarningSeries<'utc'> | null;
  recentErrors: { line: number; code: string; subsystem: string; message: string }[];
}

class ErrorRank {
  private readonly counts = new Map<string, { name: string; count: number }>();
  private omittedEvents = 0;

  add(name: string) {
    const key = name.toLowerCase();
    const existing = this.counts.get(key);
    if (!existing && this.counts.size >= MAX_GROUPS) {
      this.omittedEvents++;
      return;
    }
    if (existing) existing.count++;
    else this.counts.set(key, { name, count: 1 });
  }

  result(): MysqlErrorRank {
    const groups = [...this.counts.values()].map(({ name, count }) => ({ name, count }));
    groups.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
    return { groups: groups.slice(0, MAX_VISIBLE), omittedEvents: this.omittedEvents };
  }
}

class IncidentRank {
  private readonly groups=new Map<string,MysqlIncidentGroup>();
  omitted=0;
  add(name:string,key:string,entry:LogEntry){
    const group=this.groups.get(key);
    if(group){if(entry.level==='Error')group.errors++;else group.warnings++;}
    else if(this.groups.size<MAX_GROUPS)this.groups.set(key,{name,errors:entry.level==='Error'?1:0,warnings:entry.level==='Warning'?1:0,firstLine:entry.lineNumber});
    else this.omitted++;
  }
  result(){return [...this.groups.values()].sort((a,b)=>b.errors-a.errors||b.warnings-a.warnings||a.firstLine-b.firstLine).slice(0,MAX_VISIBLE);}
}

/** Counts from the full scan, independently of the preview retained by the worker. */
export class MysqlErrorDashboardAggregator {
  private errors = 0;
  private warnings = 0;
  private systems=0;
  private notes=0;
  private readonly subsystemIncidents=new IncidentRank();
  private readonly threads=new IncidentRank();
  private readonly diagnostics=new Map<string,MysqlDiagnosticGroup>();
  private omittedDiagnostics=0;
  private readonly recentSystems: MysqlErrorDashboardSummary['recentSystems']=[];
  private readonly codes = new ErrorRank();
  private readonly subsystems = new ErrorRank();
  private readonly trend = new ErrorWarningTrend();
  private readonly recent: MysqlErrorDashboardSummary['recentErrors'] = [];

  add(entry: LogEntry) {
    const { errorCode,subsystem,threadId } = entry.metadata;
    if(entry.level==='System'){
      this.systems++;
      if(typeof errorCode==='string'&&typeof subsystem==='string'&&entry.timestamp){
        this.recentSystems.push({line:entry.lineNumber,code:errorCode,subsystem,timestamp:entry.timestamp,message:entry.message.slice(0,144)});
        if(this.recentSystems.length>MAX_RECENT)this.recentSystems.shift();
      }
      return;
    }
    if(entry.level==='Note'){this.notes++;return;}
    if(entry.level==='Error'||entry.level==='Warning'){
      if(typeof subsystem==='string')this.subsystemIncidents.add(subsystem,subsystem.toLowerCase(),entry);
      if(typeof threadId==='string')this.threads.add(threadId,threadId,entry);
      if(typeof errorCode==='string'&&typeof subsystem==='string'){
        const key=JSON.stringify([entry.level,errorCode,subsystem.toLowerCase()]);
        const group=this.diagnostics.get(key);
        if(group)group.count++;
        else if(this.diagnostics.size<MAX_GROUPS)this.diagnostics.set(key,{level:entry.level,code:errorCode,subsystem,count:1,line:entry.lineNumber,message:entry.message.slice(0,144)});
        else this.omittedDiagnostics++;
      }
    }
    if (entry.level === 'Error') {
      this.errors++;

      if (typeof errorCode === 'string') this.codes.add(errorCode);
      if (typeof subsystem === 'string') this.subsystems.add(subsystem);
      if (typeof errorCode === 'string' && typeof subsystem === 'string') {
        this.recent.push({
          line: entry.lineNumber, code: errorCode, subsystem,
          message: entry.message.slice(0, 144).trimEnd() + (entry.message.length > 144 ? '…' : ''),
        });
        if (this.recent.length > MAX_RECENT) this.recent.shift();
      }
    } else if (entry.level === 'Warning') {
      this.warnings++;
    } else {
      return;
    }
    const time = entry.timestamp === null ? NaN : Date.parse(entry.timestamp);
    if (Number.isFinite(time)) this.trend.add(time, entry.level === 'Error' ? 'ERROR' : 'WARN');
  }

  result(): MysqlErrorDashboardSummary {
    return {
      errors: this.errors, warnings: this.warnings,systems:this.systems,notes:this.notes,
      subsystemIncidents:this.subsystemIncidents.result(),threads:this.threads.result(),
      diagnostics:[...this.diagnostics.values()].sort((a,b)=>b.count-a.count||a.line-b.line).slice(0,MAX_VISIBLE),
      omittedIncidentGroups:this.subsystemIncidents.omitted,omittedThreadGroups:this.threads.omitted,
      omittedDiagnostics:this.omittedDiagnostics,recentSystems:[...this.recentSystems].reverse(),
      codes: this.codes.result(), subsystems: this.subsystems.result(),
      trend: this.trend.result('utc'), recentErrors: [...this.recent].reverse(),
    };
  }
}
