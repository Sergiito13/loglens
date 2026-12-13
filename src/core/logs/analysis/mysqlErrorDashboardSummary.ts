import type { LogEntry } from '../parsers/types';
import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';

const MAX_GROUPS = 512;
const MAX_VISIBLE = 10;
const MAX_RECENT = 6;

export interface MysqlErrorRank {
  groups: { name: string; count: number }[];
  omittedEvents: number;
}

export interface MysqlErrorDashboardSummary {
  errors: number;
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

/** Counts from the full scan, independently of the preview retained by the worker. */
export class MysqlErrorDashboardAggregator {
  private errors = 0;
  private warnings = 0;
  private readonly codes = new ErrorRank();
  private readonly subsystems = new ErrorRank();
  private readonly trend = new ErrorWarningTrend();
  private readonly recent: MysqlErrorDashboardSummary['recentErrors'] = [];

  add(entry: LogEntry) {
    if (entry.level === 'Error') {
      this.errors++;
      const { errorCode, subsystem } = entry.metadata;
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
      errors: this.errors, warnings: this.warnings,
      codes: this.codes.result(), subsystems: this.subsystems.result(),
      trend: this.trend.result('utc'), recentErrors: [...this.recent].reverse(),
    };
  }
}
