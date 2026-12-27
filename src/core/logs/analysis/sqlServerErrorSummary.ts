import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';
import type { LogEntry } from '../parsers/types';

export const SQL_SEVERITY_BANDS = [
  {id:'0-10',min:0,max:10,label:'Informativa'},
  {id:'11-16',min:11,max:16,label:'Errores 11–16'},
  {id:'17-19',min:17,max:19,label:'Errores 17–19'},
  {id:'20-25',min:20,max:25,label:'Errores graves 20–25'},
] as const;
export type SqlSeverityBand = typeof SQL_SEVERITY_BANDS[number]['id'];
export function sqlSeverityBand(severity: unknown): SqlSeverityBand | undefined {
  return typeof severity==='number' ? SQL_SEVERITY_BANDS.find(b=>severity>=b.min&&severity<=b.max)?.id : undefined;
}
export function sqlErrorWindow(value:string) {
  const match=/^(-?\d{1,15}):(-?\d{1,15})$/u.exec(value);
  if(!match)return null;
  const start=Number(match[1]),end=Number(match[2]);
  return end>start?{start,end}:null;
}
export interface SqlServerGroup { name: string; count: number; errors: number; firstLine: number }
export interface SqlServerSummary {
  events: number; errors: number; informational: number; unknown: number;
  processes: SqlServerGroup[]; errorCodes: SqlServerGroup[]; severities: SqlServerGroup[];
  omittedProcesses: number; omittedCodes: number;
  diagnosticPairs: SqlServerGroup[];
  omittedPairs: number;
  bands: Record<SqlSeverityBand, number>;
  trend: ErrorWarningSeries<'local'> | null;
  latestErrors: Array<{ line: number; timestamp: string; message: string; process: string; severity: number; errorNumber: number; state: number }>;
}
class Counter {
  private groups = new Map<string, SqlServerGroup>();
  omitted = 0;
  add(name: string, entry: LogEntry) {
    const found = this.groups.get(name);
    if (found) { found.count++; if (entry.level === 'ERROR') found.errors++; }
    else if (this.groups.size < 500) this.groups.set(name, { name, count: 1, errors: entry.level === 'ERROR' ? 1 : 0, firstLine: entry.lineNumber });
    else this.omitted++;
  }
  result(limit: number) { return [...this.groups.values()].sort((a,b) => b.count-a.count || a.firstLine-b.firstLine).slice(0,limit); }
}
export class SqlServerAggregator {
  private events = 0; private errors = 0; private informational = 0;
  private processes = new Counter(); private codes = new Counter(); private severities = new Counter();
  private readonly pairs = new Counter();
  private readonly trend = new ErrorWarningTrend();
  private readonly bands: SqlServerSummary['bands'] = {'0-10':0,'11-16':0,'17-19':0,'20-25':0};
  private latestErrors: SqlServerSummary['latestErrors'] = [];
  add(entry: LogEntry) {
    this.events++;
    const { severity, errorNumber, state, process } = entry.metadata;
    const band = sqlSeverityBand(severity);
    if(band)this.bands[band]++;
    if (entry.level === 'ERROR') {
      this.errors++;
      if(typeof errorNumber==='number'&&typeof state==='number') this.pairs.add(errorNumber+':'+state,entry);
      if (entry.timestamp) {
        const time=Date.parse(entry.timestamp+'Z');
        if(Number.isFinite(time))this.trend.add(time,'ERROR');
        this.latestErrors.push({line:entry.lineNumber,timestamp:entry.timestamp,message:entry.message.slice(0,512),
          process:String(process),severity:Number(severity),errorNumber:Number(errorNumber),state:Number(state)});
        this.latestErrors.sort((a,b) => b.timestamp.localeCompare(a.timestamp) || b.line-a.line);
        if (this.latestErrors.length > 10) this.latestErrors.pop();
      }
    } else if (entry.level === 'INFO') this.informational++;
    this.processes.add(String(entry.metadata.process), entry);
    if (typeof entry.metadata.severity === 'number') this.severities.add(String(entry.metadata.severity), entry);
    if (typeof entry.metadata.errorNumber === 'number') this.codes.add(String(entry.metadata.errorNumber), entry);
  }
  result(): SqlServerSummary {
    return { events: this.events, errors: this.errors, informational: this.informational, unknown: this.events-this.errors-this.informational,
      processes: this.processes.result(12), errorCodes: this.codes.result(12), severities: this.severities.result(26),
      omittedProcesses: this.processes.omitted, omittedCodes: this.codes.omitted, diagnosticPairs:this.pairs.result(12), omittedPairs:this.pairs.omitted, bands:{...this.bands}, trend:this.trend.result('local'), latestErrors: this.latestErrors };
  }
}
