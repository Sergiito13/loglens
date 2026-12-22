import { SYSLOG_FACILITIES, SYSLOG_LEVELS } from '../parsers/syslog.parser';
import type { LogEntry } from '../parsers/types';

export interface SyslogGroup {
  name: string;
  count: number;
  errors: number;
  firstLine: number;
}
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

  add(name: unknown, line: number, error: boolean): void {
    if (typeof name !== 'string') return;
    const existing = this.groups.get(name);
    if (existing) {
      existing.count++;
      if (error) existing.errors++;
    } else if (this.groups.size < MAX_TRACKED) {
      this.groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: line });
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

  add(entry: LogEntry): void {
    const { severity, host, app, facilityName, variant } = entry.metadata;
    const error = typeof severity === 'number' && severity <= 3;
    this.events++;
    if (error) this.errors++;
    if (severity === 4) this.warnings++;
    if (severity === null) this.unknownPriority++;
    if (entry.timestamp === null) this.undated++;
    if (variant === 'RFC5424') this.modern++;
    this.hosts.add(host, entry.lineNumber, error);
    this.apps.add(app, entry.lineNumber, error);
    this.facilities.add(facilityName, entry.lineNumber, error);
    this.levels.add(entry.level, entry.lineNumber, error);
  }

  result(): SyslogSummary {
    return {
      events: this.events, errors: this.errors, warnings: this.warnings, undated: this.undated,
      unknownPriority: this.unknownPriority, modern: this.modern, legacy: this.events - this.modern,
      hostCount: this.hosts.size, untrackedHostEvents: this.hosts.omitted, untrackedAppEvents: this.apps.omitted,
      hosts: this.hosts.result(TOP_GROUPS), apps: this.apps.result(TOP_GROUPS),
      facilities: this.facilities.result(SYSLOG_FACILITIES.length), levels: this.levels.result(SYSLOG_LEVELS.length),
    };
  }
}
