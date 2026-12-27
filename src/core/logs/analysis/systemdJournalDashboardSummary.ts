import {
  isSystemdJournalError, isSystemdJournalBootId, isSystemdJournalService,
} from '../parsers/systemdJournalJson.parser';
import type { LogEntry } from '../parsers/types';
import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';

const MAX_GROUPS = 512;
const MAX_VISIBLE = 10;
const MAX_RECENT = 6;

export interface JournalGroup {
  key: string;
  events: number;
  errors: number;
  warnings: number;
}

export interface JournalGroupSummary {
  groups: JournalGroup[];
  omittedEvents: number;
  ungroupedEvents: number;
}

export interface SystemdJournalDashboardSummary {
  errors: number;
  warnings: number;
  unknown: number;
  services: JournalGroupSummary;
  boots: JournalGroupSummary;
  hosts: JournalGroupSummary;
  priorities: Record<string, number>;
  trend: ErrorWarningSeries<'utc'> | null;
  recentErrors: { line: number; time: number; service: string; message: string }[];
}

class JournalGroups {
  private readonly groups = new Map<string, JournalGroup>();
  private omittedEvents = 0;
  private ungroupedEvents = 0;

  add(key: string | undefined, error: boolean, warning: boolean) {
    if (key === undefined) {
      this.ungroupedEvents++;
      return;
    }
    let group = this.groups.get(key);
    if (!group) {
      if (this.groups.size >= MAX_GROUPS) {
        this.omittedEvents++;
        return;
      }
      group = { key, events: 0, errors: 0, warnings: 0 };
      this.groups.set(key, group);
    }
    group.events++;
    if (error) group.errors++;
    if (warning) group.warnings++;
  }

  result(): JournalGroupSummary {
    const groups = [...this.groups.values()].sort((a, b) => b.errors - a.errors ||
      b.warnings - a.warnings || b.events - a.events || (a.key < b.key ? -1 : a.key === b.key ? 0 : 1));
    return { groups: groups.slice(0, MAX_VISIBLE).map((group) => ({ ...group })),
      omittedEvents: this.omittedEvents, ungroupedEvents: this.ungroupedEvents };
  }
}

/** Counts every parsed event without retaining arbitrary groups or messages. */
export class SystemdJournalDashboardAggregator {
  private errors = 0;
  private warnings = 0;
  private unknown = 0;
  private readonly services = new JournalGroups();
  private readonly boots = new JournalGroups();
  private readonly hosts = new JournalGroups();
  private readonly priorities: Record<string, number> = Object.fromEntries(['emerg','alert','crit','error','warn','notice','info','debug','unknown'].map(level => [level,0]));
  private readonly trend = new ErrorWarningTrend();
  private readonly recent: SystemdJournalDashboardSummary['recentErrors'] = [];

  add(entry: LogEntry) {
    const error = isSystemdJournalError(entry.level);
    const warning = entry.level === 'warn';
    if (error) this.errors++;
    if (warning) this.warnings++;
    if (entry.level === 'unknown') this.unknown++;

    const { service, bootId, hostname } = entry.metadata;
    const hostKey = typeof hostname === 'string' && isSystemdJournalService(hostname) ? hostname.toLowerCase() : undefined;
    this.hosts.add(hostKey, error, warning);
    if (Object.hasOwn(this.priorities, entry.level)) this.priorities[entry.level]++;
    const serviceKey = typeof service === 'string' && isSystemdJournalService(service) ? service : undefined;
    const bootKey = typeof bootId === 'string' && isSystemdJournalBootId(bootId) ? bootId.toLowerCase() : undefined;
    this.services.add(serviceKey, error, warning);
    this.boots.add(bootKey, error, warning);
    if (!error && !warning) return;

    const time = entry.timestamp === null ? NaN : Date.parse(entry.timestamp);
    if (!Number.isFinite(time)) return;
    this.trend.add(time, error ? 'ERROR' : 'WARN');
    if (!error || (this.recent.length >= MAX_RECENT && time < this.recent.at(-1)!.time)) return;
    this.recent.push({ line: entry.lineNumber, time, service: serviceKey ?? '',
      message: entry.message.slice(0, 144).trimEnd() + (entry.message.length > 144 ? '…' : '') });
    this.recent.sort((a, b) => b.time - a.time || b.line - a.line);
    if (this.recent.length > MAX_RECENT) this.recent.pop();
  }

  result(): SystemdJournalDashboardSummary {
    return { errors: this.errors, warnings: this.warnings, unknown: this.unknown,
      services: this.services.result(), boots: this.boots.result(), hosts: this.hosts.result(), priorities: { ...this.priorities },
      trend: this.trend.result('utc'), recentErrors: [...this.recent] };
  }
}
