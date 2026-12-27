import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';
import type { LogEntry } from '../parsers/types';
import { SpringBootDiagnostics, type SpringBootDiagnosticsSummary } from './springBootDiagnostics';
import { TomcatDiagnostics, type TomcatDiagnosticsSummary } from './tomcatDiagnostics';

export const SPRING_BOOT_GROUP_LIMIT = 512;
const DISPLAYED_GROUPS = 10;

export type SpringBootRankRow = { name: string; count: number };
export type SpringBootRank = { groups: SpringBootRankRow[]; omittedEvents: number };
export type SpringBootTrend = ErrorWarningSeries<'utc' | 'wall'>;
export interface SpringBootDashboardSummary {
  loggers: SpringBootRank;
  exceptions: SpringBootRank;
  trends: SpringBootTrend[];
  tomcat?: TomcatDiagnosticsSummary;
  spring?: SpringBootDiagnosticsSummary;
}

class Ranking {
  private readonly counts = new Map<string, number>();
  private omittedEvents = 0;

  add(name: unknown) {
    if (typeof name !== 'string' || name.length === 0) return;
    if (name.length > 256 || (!this.counts.has(name) && this.counts.size >= SPRING_BOOT_GROUP_LIMIT)) {
      this.omittedEvents++;
      return;
    }
    this.counts.set(name, (this.counts.get(name) ?? 0) + 1);
  }

  result(): SpringBootRank {
    const groups = [...this.counts].map(([name, count]) => ({ name, count }));
    groups.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
    return { groups: groups.slice(0, DISPLAYED_GROUPS), omittedEvents: this.omittedEvents };
  }
}

/** Streaming and bounded; totals do not depend on the retained explorer preview. */
export class SpringBootDashboardAggregator {
  private readonly loggers = new Ranking();
  private readonly exceptions = new Ranking();
  private readonly utc = new ErrorWarningTrend();
  private readonly wall = new ErrorWarningTrend();

  private readonly tomcat?: TomcatDiagnostics;
  private readonly spring?: SpringBootDiagnostics;
  private readonly errorLevel: string;
  private readonly warningLevel: string;

  constructor(errorLevel = 'ERROR', warningLevel = 'WARN') {
    this.errorLevel = errorLevel;
    if (errorLevel === 'SEVERE' && warningLevel === 'WARNING') this.tomcat = new TomcatDiagnostics();
    else if (errorLevel === 'ERROR' && warningLevel === 'WARN') this.spring = new SpringBootDiagnostics();
    this.warningLevel = warningLevel;
  }

  add(entry: LogEntry) {
    this.tomcat?.add(entry);
    this.spring?.add(entry);
    if (entry.level === this.errorLevel) {
      this.loggers.add(entry.metadata.logger);
      this.exceptions.add(entry.metadata.exceptionClass);
    }
    if ((entry.level !== this.errorLevel && entry.level !== this.warningLevel) || !entry.timestamp) return;
    // The parser normalizes explicit zones to UTC. Do not mix those with unknown wall time.
    const normalized = entry.timestamp.endsWith('Z');
    const time = Date.parse(normalized ? entry.timestamp : entry.timestamp + 'Z');
    if (Number.isFinite(time)) (normalized ? this.utc : this.wall).add(time, entry.level === this.errorLevel ? 'ERROR' : 'WARN');
  }

  result(): SpringBootDashboardSummary {
    return {
      ...(this.tomcat ? {tomcat: this.tomcat.result()} : {}),
      ...(this.spring ? {spring: this.spring.result()} : {}),
      loggers: this.loggers.result(),
      exceptions: this.exceptions.result(),
      trends: [this.utc.result('utc'), this.wall.result('wall')].filter((trend) => trend !== null),
    };
  }
}
