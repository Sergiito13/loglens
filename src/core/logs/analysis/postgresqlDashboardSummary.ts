import type { LogEntry } from '../parsers/types';
import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';

const MAX_GROUPS = 512;
const MAX_VISIBLE = 10;
const MAX_LOCAL_ZONES = 4;
const durationPattern = /^duration: ([0-9]{1,14}(?:\.[0-9]{1,6})?) ms {2}(?:statement|execute [^:\r\n]{1,256}): *([\s\S]+)$/u;

export type PostgresqlRank = { groups: { name: string; count: number }[]; omittedEvents: number };
export type PostgresqlTiming = { line: number; durationMs: number; database?: string; excerpt: string };

export interface PostgresqlDashboardSummary {
  errors: number;
  warnings: number;
  databases: PostgresqlRank;
  sqlStates: PostgresqlRank;
  trends: ErrorWarningSeries<string>[];
  omittedTrendEvents: number;
  timedStatements: number;
  slowest: PostgresqlTiming[];
}

export function isPostgresqlError(level: string): boolean {
  return level === 'ERROR' || level === 'FATAL' || level === 'PANIC';
}

class Ranking {
  private readonly counts = new Map<string, number>();
  private omittedEvents = 0;

  add(name: unknown) {
    if (typeof name !== 'string' || name === '') return;
    if (name.length > 256 || (!this.counts.has(name) && this.counts.size >= MAX_GROUPS)) {
      this.omittedEvents++;
      return;
    }
    this.counts.set(name, (this.counts.get(name) ?? 0) + 1);
  }

  result(): PostgresqlRank {
    const groups = [...this.counts].map(([name, count]) => ({ name, count }));
    groups.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
    return { groups: groups.slice(0, MAX_VISIBLE), omittedEvents: this.omittedEvents };
  }
}

/** Collect bounded results while scanning every event; never retain full statements. */
export class PostgresqlDashboardAggregator {
  private errors = 0;
  private warnings = 0;
  private omittedTrendEvents = 0;
  private timedStatements = 0;
  private readonly slowest: PostgresqlTiming[] = [];
  private readonly databases = new Ranking();
  private readonly sqlStates = new Ranking();
  private readonly utc = new ErrorWarningTrend();
  private readonly local = new Map<string, ErrorWarningTrend>();

  add(entry: LogEntry) {
    if (isPostgresqlError(entry.level)) {
      this.errors++;
      this.databases.add(entry.metadata.database);
      this.sqlStates.add(entry.metadata.sqlState);
      this.addTrend(entry, 'ERROR');
    } else if (entry.level === 'WARNING') {
      this.warnings++;
      this.addTrend(entry, 'WARN');
    } else if (entry.level === 'LOG' && entry.message.startsWith('duration: ')) {
      this.addTiming(entry);
    }
  }

  private addTrend(entry: LogEntry, level: 'ERROR' | 'WARN') {
    if (!entry.timestamp) return;
    const utc = entry.timestamp.endsWith('Z');
    const time = Date.parse(utc ? entry.timestamp : entry.timestamp + 'Z');
    if (!Number.isFinite(time)) return;
    if (utc) {
      this.utc.add(time, level);
      return;
    }
    const key = String(entry.metadata.logTimezone ?? 'desconocida');
    let trend = this.local.get(key);
    if (!trend) {
      if (this.local.size >= MAX_LOCAL_ZONES) {
        this.omittedTrendEvents++;
        return;
      }
      trend = new ErrorWarningTrend();
      this.local.set(key, trend);
    }
    trend.add(time, level);
  }

  private addTiming(entry: LogEntry) {
    const match = durationPattern.exec(entry.message);
    if (!match) return;
    const durationMs = Number(match[1]);
    const sql = match[2].trimStart();
    if (!sql) return;
    this.timedStatements++;
    const tail = this.slowest.at(-1);
    if (tail && this.slowest.length === MAX_VISIBLE && durationMs <= tail.durationMs) return;
    const database = entry.metadata.database;
    const excerpt = sql.slice(0, 144).replace(/\s+/gu, ' ') + (sql.length > 144 ? '…' : '');
    this.slowest.push({
      line: entry.lineNumber, durationMs, excerpt,
      ...(typeof database === 'string' && database.length <= 256 ? { database } : {}),
    });
    this.slowest.sort((a, b) => b.durationMs - a.durationMs || a.line - b.line);
    if (this.slowest.length > MAX_VISIBLE) this.slowest.pop();
  }

  result(): PostgresqlDashboardSummary {
    return {
      errors: this.errors, warnings: this.warnings,
      databases: this.databases.result(), sqlStates: this.sqlStates.result(),
      trends: [
        this.utc.result('utc'),
        ...[...this.local].map(([zone, trend]) => trend.result('local:' + zone)),
      ].filter((trend) => trend !== null),
      omittedTrendEvents: this.omittedTrendEvents,
      timedStatements: this.timedStatements, slowest: [...this.slowest],
    };
  }
}
