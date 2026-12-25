import type { LogEntry } from '../parsers/types';

export interface SqlServerGroup { name: string; count: number; errors: number; firstLine: number }
export interface SqlServerSummary {
  events: number; errors: number; informational: number; unknown: number;
  processes: SqlServerGroup[]; errorCodes: SqlServerGroup[]; severities: SqlServerGroup[];
  omittedProcesses: number; omittedCodes: number;
  latestErrors: Array<{ line: number; timestamp: string; message: string }>;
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
  private latestErrors: SqlServerSummary['latestErrors'] = [];
  add(entry: LogEntry) {
    this.events++;
    if (entry.level === 'ERROR') {
      this.errors++;
      if (entry.timestamp) {
        this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, message: entry.message.slice(0,512) });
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
      omittedProcesses: this.processes.omitted, omittedCodes: this.codes.omitted, latestErrors: this.latestErrors };
  }
}
