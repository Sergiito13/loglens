import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';
import { SYSLOG_FACILITIES, SYSLOG_LEVELS } from '../parsers/syslog.parser';
import type { LogEntry } from '../parsers/types';

export interface SyslogGroup {
  name: string;
  count: number;
  errors: number;
  warnings: number;
  firstLine: number;
}
export interface SyslogIncident { line: number; level: string; host: string; app: string; facility: string; sourceTime: string; msgId: string; variant: string }
export interface SyslogSummary {
  events: number;
  errors: number;
  warnings: number;
  undated: number;
  unknownPriority: number;
  modern: number;
  legacy: number;
  hostCount: number;
  untrackedHostEvents: number;
  untrackedAppEvents: number;
  trend: ErrorWarningSeries<'utc'> | null;
  recent: SyslogIncident[];
  hosts: SyslogGroup[];
  apps: SyslogGroup[];
  facilities: SyslogGroup[];
  levels: SyslogGroup[];
}

const MAX_TRACKED = 500;
const TOP_GROUPS = 12;

class GroupCounter {
  private readonly groups = new Map<string, SyslogGroup>();
  omitted = 0;

  get size() { return this.groups.size; }

  add(name: unknown, line: number, error: boolean, warning: boolean): void {
    if (typeof name !== 'string') return;
    const existing = this.groups.get(name);
    if (existing) {
      existing.count++;
      if (error) existing.errors++;
      if (warning) existing.warnings++;
    } else if (this.groups.size < MAX_TRACKED) {
      this.groups.set(name, { name, count: 1, errors: error ? 1 : 0, warnings: warning ? 1 : 0, firstLine: line });
    } else this.omitted++;
  }

  result(limit: number): SyslogGroup[] {
    return [...this.groups.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine).slice(0, limit);
  }
}

/** Full-file counts; bounded host/app cardinality and no raw messages or structured data in rankings. */
export class SyslogAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private undated = 0;
  private unknownPriority = 0;
  private modern = 0;
  private readonly hosts = new GroupCounter();
  private readonly apps = new GroupCounter();
  private readonly facilities = new GroupCounter();
  private readonly levels = new GroupCounter();
  private readonly trend = new ErrorWarningTrend();
  private readonly recent: SyslogIncident[] = [];

  add(entry: LogEntry): void {
    const { severity, host, app, facilityName, variant } = entry.metadata;
    const error = typeof severity === 'number' && severity <= 3;
    this.events++;
    if (error) this.errors++;
    if (severity === 4) this.warnings++;
    if (severity === null) this.unknownPriority++;
    if (entry.timestamp === null) this.undated++;
    if (variant === 'RFC5424') this.modern++;
    const warning = severity === 4;
    if (error || warning) {
      const t=entry.timestamp?Date.parse(entry.timestamp):NaN;
      if (Number.isFinite(t)) this.trend.add(t,error?'ERROR':'WARN');
      this.recent.push({line:entry.lineNumber,level:entry.level,host:String(host??''),app:String(app??''),facility:String(facilityName??''),sourceTime:String(entry.metadata.sourceTimestamp??''),msgId:String(entry.metadata.msgId??''),variant:String(variant??'')});
      if (this.recent.length>6) this.recent.shift();
    }
    this.hosts.add(host, entry.lineNumber, error, warning);
    this.apps.add(app, entry.lineNumber, error, warning);
    this.facilities.add(facilityName, entry.lineNumber, error, warning);
    this.levels.add(entry.level, entry.lineNumber, error, warning);
  }

  result(): SyslogSummary {
    return {
      trend: this.trend.result('utc'), recent: [...this.recent].reverse(), events: this.events, errors: this.errors, warnings: this.warnings, undated: this.undated,
      unknownPriority: this.unknownPriority, modern: this.modern, legacy: this.events - this.modern,
      hostCount: this.hosts.size, untrackedHostEvents: this.hosts.omitted, untrackedAppEvents: this.apps.omitted,
      hosts: this.hosts.result(TOP_GROUPS), apps: this.apps.result(TOP_GROUPS),
      facilities: this.facilities.result(SYSLOG_FACILITIES.length), levels: this.levels.result(SYSLOG_LEVELS.length),
    };
  }
}
