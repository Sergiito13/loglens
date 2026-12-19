import { emptyHttpFamilies, HttpActivityAggregator, httpStatusFamily, type HttpActivity, type HttpStatusFamilies } from './httpAccessOverview';
import type { LogEntry } from '../parsers/types';

const MAX_ROUTES = 256;
const BOUNDS = [0, .1, .5, 1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750,
  1000, 1500, 2000, 3000, 5000, 10_000, 30_000, 60_000, 120_000, 300_000, 600_000, 3_600_000];

class Latency {
  private readonly counts = new Uint32Array(BOUNDS.length + 1);
  samples = 0;
  max = 0;

  add(ms: number) {
    const index = BOUNDS.findIndex(bound => ms <= bound);
    this.counts[index < 0 ? BOUNDS.length : index]++;
    this.samples++;
    this.max = Math.max(this.max, ms);
  }

  p95() {
    if (!this.samples) return null;
    let rank = Math.ceil(this.samples * .95);
    for (let i = 0; i < this.counts.length; i++) {
      rank -= this.counts[i];
      if (rank <= 0) return Math.min(BOUNDS[i] ?? this.max, this.max);
    }
    return null;
  }
}

export interface CaddySlowRoute {
  host: string;
  method: string;
  path: string;
  line: number;
  samples: number;
  p95Ms: number;
}

export interface CaddyAccessSummary {
  requests: number;
  statusFamilies: HttpStatusFamilies;
  loggedNop: number;
  latencySamples: number;
  p95Ms: number | null;
  activity: HttpActivity | null;
  slowRoutes: CaddySlowRoute[];
  omittedRouteSamples: number;
}

export class CaddyAccessAggregator {
  private requests = 0;
  private readonly families = emptyHttpFamilies();
  private loggedNop = 0;
  private readonly latency = new Latency();
  private readonly activity = new HttpActivityAggregator();
  private readonly routes = new Map<string, { host: string; method: string; path: string; line: number; timing: Latency; slowest: number }>();
  private omittedRouteSamples = 0;

  add({ metadata, timestamp, lineNumber }: LogEntry) {
    this.requests++;
    const { status, durationMs, host, method, path } = metadata;
    if (status === 0) this.loggedNop++;
    else if (typeof status === 'number') {
      const family = httpStatusFamily(status);
      this.families[family]++;
      const time = timestamp ? Date.parse(timestamp) : NaN;
      if (Number.isFinite(time)) this.activity.add(time, family, lineNumber);
    }
    if (typeof durationMs !== 'number') return;
    this.latency.add(durationMs);
    if (typeof host !== 'string' || typeof method !== 'string' || typeof path !== 'string') return;
    const key = JSON.stringify([host, method, path]);
    let route = this.routes.get(key);
    if (!route) {
      if (this.routes.size >= MAX_ROUTES) {
        this.omittedRouteSamples++;
        return;
      }
      route = { host, method, path, line: lineNumber, timing: new Latency(), slowest: durationMs };
      this.routes.set(key, route);
    }
    if (durationMs > route.slowest) {
      route.slowest = durationMs;
      route.line = lineNumber;
    }
    route.timing.add(durationMs);
  }

  result(): CaddyAccessSummary {
    return {
      requests: this.requests, statusFamilies: { ...this.families }, loggedNop: this.loggedNop,
      latencySamples: this.latency.samples, p95Ms: this.latency.p95(), activity: this.activity.result(),
      slowRoutes: [...this.routes.values()].map(({ host, method, path, line, timing }) => ({
        host, method, path, line, samples: timing.samples, p95Ms: timing.p95() ?? 0,
      })).sort((a, b) => b.p95Ms - a.p95Ms || b.samples - a.samples || a.line - b.line).slice(0, 12),
      omittedRouteSamples: this.omittedRouteSamples,
    };
  }
}
