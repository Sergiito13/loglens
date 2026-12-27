import { isRabbitmqError, MAX_RABBITMQ_GROUP_CHARS } from '../parsers/rabbitmqJson.parser';
import type { LogEntry } from '../parsers/types';

export interface RabbitmqGroup { name: string; count: number; errors: number; firstLine: number }
export interface RabbitmqSummary {
  events: number;
  errors: number;
  warnings: number;
  levels: RabbitmqGroup[];
  domains: RabbitmqGroup[];
  processes: RabbitmqGroup[];
  modules: RabbitmqGroup[];
  omittedModules: number;
  missingDomains: number;
  omittedDomains: number;
  omittedProcesses: number;
  connectionErrors: number;
  channelErrors: number;
  latestErrors: Array<{ line: number; timestamp: string; level: string; message: string; domain: string; pid: string; module: string }>;
}
class GroupCounter {
  private readonly groups = new Map<string, RabbitmqGroup>();
  omitted = 0;
  add(name: unknown, entry: LogEntry, error: boolean) {
    if (typeof name !== 'string' || name.length === 0) return;
    if (name.length > MAX_RABBITMQ_GROUP_CHARS || /[\r\n\t]/u.test(name)) { this.omitted++; return; }
    const group = this.groups.get(name);
    if (group) { group.count++; if (error) group.errors++; }
    else if (this.groups.size < 500) this.groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: entry.lineNumber });
    else this.omitted++;
  }
  result(): RabbitmqGroup[] {
    return [...this.groups.values()].sort((a,b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine).slice(0,12);
  }
}

/** Streaming counts: category-specific errors only when an explicit native domain is recorded. */
export class RabbitmqAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private missingDomains = 0;
  private connectionErrors = 0;
  private channelErrors = 0;
  private levels = new GroupCounter();
  private domains = new GroupCounter();
  private processes = new GroupCounter();
  private modules = new GroupCounter();
  private latestErrors: RabbitmqSummary['latestErrors'] = [];
  add(entry: LogEntry) {
    this.events++;
    const error = isRabbitmqError(entry.level);
    if (error) this.errors++;
    if (entry.level === 'WARNING') this.warnings++;
    this.levels.add(entry.level, entry, error);
    const domain = entry.metadata.domain;
    if (typeof domain !== 'string' || !domain) this.missingDomains++;
    else this.domains.add(domain, entry, error);
    this.processes.add(entry.metadata.pid, entry, error);
    this.modules.add(entry.metadata.module, entry, error);
    if (error && domain === 'rabbitmq.connection') this.connectionErrors++;
    if (error && domain === 'rabbitmq.channel') this.channelErrors++;
    if (error && entry.timestamp) {
      this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, level: entry.level, message: entry.message.slice(0, 512),
        domain: String(domain??'').slice(0,512), pid:String(entry.metadata.pid??'').slice(0,64), module:String(entry.metadata.module??'').slice(0,512) });
      this.latestErrors.sort((a,b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
      if (this.latestErrors.length > 10) this.latestErrors.pop();
    }
  }
  result(): RabbitmqSummary {
    return {
      events: this.events, errors: this.errors, warnings: this.warnings, levels: this.levels.result(),
      domains: this.domains.result(), processes: this.processes.result(), missingDomains: this.missingDomains,
      omittedDomains: this.domains.omitted, omittedProcesses: this.processes.omitted,
      modules:this.modules.result(), omittedModules:this.modules.omitted,
      connectionErrors: this.connectionErrors, channelErrors: this.channelErrors, latestErrors: [...this.latestErrors],
    };
  }
}
