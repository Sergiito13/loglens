import type { LogEntry } from '../parsers/types';

const HOUR_MS = 60 * 60 * 1000;
const MAX_BUCKETS = 120;
const MAX_GROUPS = 512;
const MAX_GROUP_NAME = 512;
const TOP = 10;

export interface PhpFpmSlowRank { groups: { name: string; count: number }[]; omitted: number }
export interface PhpFpmSlowDashboardSummary {
  pools: PhpFpmSlowRank;
  scripts: PhpFpmSlowRank;
  functions: PhpFpmSlowRank;
  files: PhpFpmSlowRank;
  timeline: { stepMs: number; buckets: { time: number; count: number }[] };
  recent: { line: number; script: string; pool: string; timestamp: string | null }[];
}

class BoundedRanking {
  readonly counts = new Map<string, number>();
  omitted = 0;
  add(value: unknown) {
    if (typeof value !== 'string' || !value) return;
    const count = this.counts.get(value);
    if (count !== undefined) this.counts.set(value, count + 1);
    else if (value.length > MAX_GROUP_NAME || this.counts.size >= MAX_GROUPS) this.omitted++;
    else this.counts.set(value, 1);
  }
  result(): PhpFpmSlowRank {
    return {
      groups: [...this.counts]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name === b.name ? 0 : 1))
        .slice(0, TOP),
      omitted: this.omitted,
    };
  }
}

/** Full-file counts and bounded diagnostics. No durations are available in this format. */
export class PhpFpmSlowDashboardAggregator {
  readonly pools = new BoundedRanking();
  readonly scripts = new BoundedRanking();
  readonly functions = new BoundedRanking();
  readonly files = new BoundedRanking();
  readonly buckets = new Map<number, number>();
  readonly recent: PhpFpmSlowDashboardSummary['recent'] = [];
  stepMs = HOUR_MS;
  first = Infinity;
  last = -Infinity;

  add(entry: LogEntry) {
    const { pool, script, topFunction, topFile, wallTimeMs } = entry.metadata;
    this.pools.add(pool);
    this.scripts.add(script);
    this.functions.add(topFunction);
    this.files.add(topFile);
    this.recent.push({ line: entry.lineNumber, script: String(script ?? '').slice(0, MAX_GROUP_NAME),
      pool: String(pool ?? ''), timestamp: entry.timestamp });
    if (this.recent.length > TOP) this.recent.shift();
    if (typeof wallTimeMs !== 'number' || !Number.isFinite(wallTimeMs)) return;
    this.first = Math.min(this.first, wallTimeMs);
    this.last = Math.max(this.last, wallTimeMs);
    const oldStep = this.stepMs;
    while (Math.floor(this.last / this.stepMs) - Math.floor(this.first / this.stepMs) >= MAX_BUCKETS) this.stepMs *= 2;
    if (oldStep !== this.stepMs) {
      const current = [...this.buckets];
      this.buckets.clear();
      for (const [time, count] of current) this.addBucket(time, count);
    }
    this.addBucket(wallTimeMs, 1);
  }

  private addBucket(time: number, count: number) {
    const key = Math.floor(time / this.stepMs) * this.stepMs;
    this.buckets.set(key, (this.buckets.get(key) ?? 0) + count);
  }

  result(): PhpFpmSlowDashboardSummary {
    const buckets: PhpFpmSlowDashboardSummary['timeline']['buckets'] = [];
    if (Number.isFinite(this.first)) {
      for (let time = Math.floor(this.first / this.stepMs) * this.stepMs; time <= this.last; time += this.stepMs)
        buckets.push({ time, count: this.buckets.get(time) ?? 0 });
    }
    return {
      pools: this.pools.result(), scripts: this.scripts.result(),
      functions: this.functions.result(), files: this.files.result(),
      timeline: { stepMs: this.stepMs, buckets }, recent: this.recent.slice().reverse(),
    };
  }
}
