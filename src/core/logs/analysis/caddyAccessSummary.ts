import { LatencyHistogram } from './LatencyHistogram';
import { emptyHttpFamilies, HttpActivityAggregator, httpStatusFamily, type HttpActivity, type HttpStatusFamilies } from './httpAccessOverview';
import type { LogEntry } from '../parsers/types';

const MAX_ROUTES = 256;
const MAX_HOSTS = 128;

export const CADDY_LATENCY_BANDS = [
  { id: 'fast', label: 'Hasta 100 ms', min: -1, max: 100 },
  { id: 'normal', label: '100–500 ms', min: 100, max: 500 },
  { id: 'elevated', label: '500 ms–1 s', min: 500, max: 1000 },
  { id: 'slow', label: 'Más de 1 s', min: 1000, max: Infinity },
] as const;
export type CaddyLatencyBand = (typeof CADDY_LATENCY_BANDS)[number]['id'];
export function caddyLatencyBand(ms: number): CaddyLatencyBand {
  return CADDY_LATENCY_BANDS.find(band => ms > band.min && ms <= band.max)!.id;
}
export interface CaddyHostSummary {
  host: string;
  requests: number;
  clientErrors: number;
  serverErrors: number;
  latencySamples: number;
  p95Ms: number | null;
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
  hosts: CaddyHostSummary[];
  omittedHostRequests: number;
  latencyBands: Record<CaddyLatencyBand, number>;
}

export class CaddyAccessAggregator {
  private requests = 0;
  private readonly families = emptyHttpFamilies();
  private loggedNop = 0;
  private readonly latency = new LatencyHistogram();
  private readonly activity = new HttpActivityAggregator();
  private readonly routes = new Map<string, { host: string; method: string; path: string; line: number; timing: LatencyHistogram; slowest: number }>();
  private omittedRouteSamples = 0;
  private readonly hosts = new Map<string, { requests: number; clientErrors: number; serverErrors: number; timing: LatencyHistogram }>();
  private omittedHostRequests = 0;
  private readonly latencyBands: Record<CaddyLatencyBand, number> = { fast: 0, normal: 0, elevated: 0, slow: 0 };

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
    if (typeof host === 'string') {
      let domain = this.hosts.get(host);
      if (!domain && this.hosts.size < MAX_HOSTS) {
        domain = { requests: 0, clientErrors: 0, serverErrors: 0, timing: new LatencyHistogram() };
        this.hosts.set(host, domain);
      }
      if (domain) {
        domain.requests++;
        if (typeof status === 'number' && status >= 400 && status < 500) domain.clientErrors++;
        if (typeof status === 'number' && status >= 500) domain.serverErrors++;
        if (typeof durationMs === 'number') domain.timing.add(durationMs);
      } else this.omittedHostRequests++;
    }
    if (typeof durationMs !== 'number') return;
    this.latency.add(durationMs);
    this.latencyBands[caddyLatencyBand(durationMs)]++;
    if (typeof host !== 'string' || typeof method !== 'string' || typeof path !== 'string') return;
    const key = JSON.stringify([host, method, path]);
    let route = this.routes.get(key);
    if (!route) {
      if (this.routes.size >= MAX_ROUTES) {
        this.omittedRouteSamples++;
        return;
      }
      route = { host, method, path, line: lineNumber, timing: new LatencyHistogram(), slowest: durationMs };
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
      hosts: [...this.hosts.entries()].map(([host, { requests, clientErrors, serverErrors, timing }]) => ({
        host, requests, clientErrors, serverErrors, latencySamples: timing.samples, p95Ms: timing.p95(),
      })).sort((a, b) => b.serverErrors - a.serverErrors || b.clientErrors - a.clientErrors ||
        b.requests - a.requests || a.host.localeCompare(b.host)).slice(0, 12),
      omittedHostRequests: this.omittedHostRequests,
      latencyBands: { ...this.latencyBands },
    };
  }
}
