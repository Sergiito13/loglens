import type { LogEntry } from '../parsers/types';
import { AspnetCoreDiagnostics, type AspnetCoreDiagnosticsSummary } from './aspnetCoreDiagnostics';
import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';

const MAX_GROUPS = 512;
const MAX_VISIBLE = 10;
const MAX_RECENT = 6;

export interface AspnetRank {
  groups: { name: string; count: number }[];
  omittedEvents: number;
}

export interface AspnetCoreDashboardSummary {
  diagnostics: AspnetCoreDiagnosticsSummary;
  errors: number;
  warnings: number;
  exceptions: number;
  withoutComparableDate: number;
  categories: AspnetRank;
  eventIds: AspnetRank;
  trend: ErrorWarningSeries<'utc'> | null;
  recentErrors: { line: number; level: string; category: string; eventId: number; message: string }[];
}

class ErrorRank {
  private readonly counts = new Map<string, number>();
  private omittedEvents = 0;

  add(name: string) {
    const count = this.counts.get(name);
    if (count === undefined && this.counts.size >= MAX_GROUPS) {
      this.omittedEvents++;
      return;
    }
    this.counts.set(name, (count ?? 0) + 1);
  }

  result(): AspnetRank {
    const groups = Array.from(this.counts, ([name, count]) => ({ name, count }));
    groups.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
    return { groups: groups.slice(0, MAX_VISIBLE), omittedEvents: this.omittedEvents };
  }
}

/** Full-file counts with bounded memory. Only explicit UTC/offset times are comparable. */
export class AspnetCoreDashboardAggregator {
  private readonly diagnostics = new AspnetCoreDiagnostics();
  private errors = 0;
  private warnings = 0;
  private exceptions = 0;
  private withoutComparableDate = 0;
  private readonly categories = new ErrorRank();
  private readonly eventIds = new ErrorRank();
  private readonly trend = new ErrorWarningTrend();
  private readonly recent: AspnetCoreDashboardSummary['recentErrors'] = [];

  add(entry: LogEntry) {
    this.diagnostics.add(entry);
    const { category, eventId, exception } = entry.metadata;
    if (typeof exception === 'string' && exception.length > 0) this.exceptions++;
    const isError = entry.level === 'Error' || entry.level === 'Critical';
    if (isError) {
      this.errors++;
      if (typeof category === 'string' && typeof eventId === 'number') {
        // Keep the ranking key identical to the exact-match editor filter.
        if (category.trim() && category.length <= 256 && !/[\r\n]/u.test(category)) this.categories.add(category);
        this.eventIds.add(String(eventId));
        const message = entry.message || (typeof exception === 'string' ? exception.split('\n', 1)[0] : '');
        this.recent.push({ line: entry.lineNumber, level: entry.level, category: category.slice(0, 144), eventId,
          message: message.slice(0, 144).trimEnd() + (message.length > 144 ? '…' : '') });
        if (this.recent.length > MAX_RECENT) this.recent.shift();
      }
    } else if (entry.level === 'Warning') {
      this.warnings++;
    } else {
      return;
    }
    // The parser normalizes zoned timestamps to a trailing Z.
    if (!entry.timestamp?.endsWith('Z')) {
      this.withoutComparableDate++;
      return;
    }
    const time = Date.parse(entry.timestamp);
    if (Number.isFinite(time)) this.trend.add(time, isError ? 'ERROR' : 'WARN');
    else this.withoutComparableDate++;
  }

  result(): AspnetCoreDashboardSummary {
    return {
      diagnostics: this.diagnostics.result(), errors: this.errors, warnings: this.warnings, exceptions: this.exceptions,
      withoutComparableDate: this.withoutComparableDate,
      categories: this.categories.result(), eventIds: this.eventIds.result(),
      trend: this.trend.result('utc'), recentErrors: [...this.recent].reverse(),
    };
  }
}
