import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';
import type { LogEntry } from '../parsers/types';
import { WINDOWS_LEVELS } from '../parsers/windowsEventXml.parser';

const GROUP_LIMIT = 500;
const DISPLAY_LIMIT = 12;
const countErrors = (entry: LogEntry) => entry.level === 'CRITICAL' || entry.level === 'ERROR';

export interface WindowsEventGroup { name: string; count: number; errors: number; warnings: number; firstLine: number }
export interface WindowsEventGroups { groups: WindowsEventGroup[]; tracked: number; omitted: number; unknown: number }

class GroupCounter {
  private readonly rows = new Map<string, WindowsEventGroup>();
  private omitted = 0;
  private unknown = 0;
  add(name: string | null, entry: LogEntry) {
    if (!name) { this.unknown++; return; }
    let row = this.rows.get(name);
    if (!row) {
      if (this.rows.size >= GROUP_LIMIT) { this.omitted++; return; }
      row = { name, count: 0, errors: 0, warnings: 0, firstLine: entry.lineNumber };
      this.rows.set(name, row);
    }
    row.count++;
    row.errors += Number(countErrors(entry));
    row.warnings += Number(entry.level === 'WARNING');
  }
  finish(): WindowsEventGroups {
    return { groups: [...this.rows.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.name.localeCompare(b.name)).slice(0, DISPLAY_LIMIT),
      tracked: this.rows.size, omitted: this.omitted, unknown: this.unknown };
  }
}

export interface WindowsIncident { line: number; time: number | null; provider: string; eventId: number; channel: string; computer: string; level: string }

export interface WindowsEventXmlSummary {
  events: number; invalidEvents: number; errors: number; warnings: number; undated: number;
  trend: ErrorWarningSeries<'utc'> | null; recent: WindowsIncident[];
  unknownLevel: number; levels: WindowsEventGroup[];
  providers: WindowsEventGroups; computers: WindowsEventGroups; channels: WindowsEventGroups; eventIds: WindowsEventGroups;
}

export function windowsEventIdentity(entry: LogEntry): string | null {
  return typeof entry.metadata.provider === 'string' && typeof entry.metadata.eventId === 'number' ? entry.metadata.provider + ' · ' + entry.metadata.eventId : null;
}
const text = (value: unknown) => typeof value === 'string' && value ? value : null;

export class WindowsEventXmlAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private undated = 0;
  private unknownLevel = 0;
  private readonly levels = new Map<string, WindowsEventGroup>();
  private readonly providers = new GroupCounter();
  private readonly computers = new GroupCounter();
  private readonly channels = new GroupCounter();
  private readonly eventIds = new GroupCounter();
  private readonly trend = new ErrorWarningTrend();
  private readonly recent: WindowsIncident[] = [];

  add(entry: LogEntry) {
    this.events++;
    const error = countErrors(entry);
    this.errors += Number(error);
    this.warnings += Number(entry.level === 'WARNING');
    this.undated += Number(!entry.timestamp);
    this.unknownLevel += Number(entry.level === 'UNKNOWN' || entry.level === 'CUSTOM');
    let level = this.levels.get(entry.level);
    if (!level) {
      level = { name: entry.level, count: 0, errors: 0, warnings: 0, firstLine: entry.lineNumber };
      this.levels.set(entry.level, level);
    }
    level.count++;
    level.errors += Number(error);
    level.warnings += Number(entry.level === 'WARNING');
    const provider = text(entry.metadata.provider);
    if (error || entry.level === 'WARNING') {
      const parsed = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
      const time = Number.isFinite(parsed) ? parsed : null;
      if (time !== null) this.trend.add(time, error ? 'ERROR' : 'WARN');
      this.recent.push({line:entry.lineNumber,time,provider:provider ?? '',eventId:Number(entry.metadata.eventId),channel:text(entry.metadata.channel) ?? '',computer:text(entry.metadata.computer) ?? '',level:entry.level});
      if (this.recent.length > 6) this.recent.shift();
    }
    this.providers.add(provider, entry);
    this.computers.add(text(entry.metadata.computer), entry);
    this.channels.add(text(entry.metadata.channel), entry);
    this.eventIds.add(windowsEventIdentity(entry), entry);
  }
  finish(invalidEvents: number): WindowsEventXmlSummary {
    return { events: this.events, invalidEvents, errors: this.errors, warnings: this.warnings, undated: this.undated,
      trend: this.trend.result('utc'), recent: [...this.recent].reverse(), unknownLevel: this.unknownLevel, levels: WINDOWS_LEVELS.flatMap(level => { const row = this.levels.get(level); return row ? [row] : []; }),
      providers: this.providers.finish(), computers: this.computers.finish(), channels: this.channels.finish(), eventIds: this.eventIds.finish() };
  }
}
