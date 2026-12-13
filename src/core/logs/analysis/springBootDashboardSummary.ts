import type { LogEntry } from '../parsers/types';

export const SPRING_BOOT_GROUP_LIMIT = 512;
const MAX_BUCKETS = 64;
const DISPLAYED_GROUPS = 10;

export type SpringBootRankRow = { name: string; count: number };
export type SpringBootRank = { groups: SpringBootRankRow[]; omittedEvents: number };
type Bucket = { errors: number; warnings: number };
export type SpringBootTrend = {
  clock: 'utc' | 'wall';
  stepMs: number;
  buckets: Array<Bucket & { time: number }>;
};
export interface SpringBootDashboardSummary {
  loggers: SpringBootRank;
  exceptions: SpringBootRank;
  trends: SpringBootTrend[];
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

class Trend {
  private stepMs = 1000;
  private first = Infinity;
  private last = -Infinity;
  private buckets = new Map<number, Bucket>();

  private bucket(time: number) {
    return Math.floor(time / this.stepMs) * this.stepMs;
  }

  private addCounts(buckets: Map<number, Bucket>, time: number, errors: number, warnings: number) {
    const key = this.bucket(time);
    const current = buckets.get(key);
    if (current) {
      current.errors += errors;
      current.warnings += warnings;
    } else {
      buckets.set(key, { errors, warnings });
    }
  }

  add(time: number, level: 'ERROR' | 'WARN') {
    this.first = Math.min(this.first, time);
    this.last = Math.max(this.last, time);
    const previousStep = this.stepMs;
    while ((this.bucket(this.last) - this.bucket(this.first)) / this.stepMs >= MAX_BUCKETS) this.stepMs *= 2;
    if (this.stepMs !== previousStep) {
      const rebinned = new Map<number, Bucket>();
      for (const [time, { errors, warnings }] of this.buckets) {
        this.addCounts(rebinned, time, errors, warnings);
      }
      this.buckets = rebinned;
    }
    this.addCounts(this.buckets, time, level === 'ERROR' ? 1 : 0, level === 'WARN' ? 1 : 0);
  }

  result(clock: SpringBootTrend['clock']): SpringBootTrend | null {
    if (!this.buckets.size) return null;
    const start = this.bucket(this.first);
    const end = this.bucket(this.last);
    const buckets = Array.from({ length: (end - start) / this.stepMs + 1 }, (_, index) => {
      const time = start + index * this.stepMs;
      return { time, ...(this.buckets.get(time) ?? { errors: 0, warnings: 0 }) };
    });
    return { clock, stepMs: this.stepMs, buckets };
  }
}

/** Streaming and bounded; totals do not depend on the retained explorer preview. */
export class SpringBootDashboardAggregator {
  private readonly loggers = new Ranking();
  private readonly exceptions = new Ranking();
  private readonly utc = new Trend();
  private readonly wall = new Trend();

  add(entry: LogEntry) {
    if (entry.level === 'ERROR') {
      this.loggers.add(entry.metadata.logger);
      this.exceptions.add(entry.metadata.exceptionClass);
    }
    if ((entry.level !== 'ERROR' && entry.level !== 'WARN') || !entry.timestamp) return;
    // The parser normalizes explicit zones to UTC. Do not mix those with unknown wall time.
    const normalized = entry.timestamp.endsWith('Z');
    const time = Date.parse(normalized ? entry.timestamp : entry.timestamp + 'Z');
    if (Number.isFinite(time)) (normalized ? this.utc : this.wall).add(time, entry.level);
  }

  result(): SpringBootDashboardSummary {
    return {
      loggers: this.loggers.result(),
      exceptions: this.exceptions.result(),
      trends: [this.utc.result('utc'), this.wall.result('wall')].filter((trend) => trend !== null),
    };
  }
}
