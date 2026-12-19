import type { LogEntry } from '../parsers/types';
import { httpAccessPath } from './httpAccessRoutes';

export const HTTP_STATUS_FAMILIES = ['1xx', '2xx', '3xx', '4xx', '5xx'] as const;
export type HttpStatusFamily = (typeof HTTP_STATUS_FAMILIES)[number];
export type HttpStatusFamilies = Record<HttpStatusFamily, number>;
export const emptyHttpFamilies = (): HttpStatusFamilies => ({ '1xx': 0, '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 });
export function httpStatusFamily(status: number): HttpStatusFamily {
  return HTTP_STATUS_FAMILIES[Math.trunc(status / 100) - 1];
}

const MAX_BUCKETS = 64;
const TOP = 8;
const ROUTE_LIMIT = 4_096;
const REFERRER_LIMIT = 1_024;
export const HTTP_ACCESS_PATH_LIMIT = 2_048;
export const isHttpAccessMethod = (value: string) => /^[!#$%&'*+.^_\x60|~\w-]{1,32}$/.test(value);
export const isHttpAccessPath = (value: string) =>
  value.length <= HTTP_ACCESS_PATH_LIMIT && value.startsWith('/') && !/[\s?]/.test(value);

export interface HttpActivityBin { time: number; counts: HttpStatusFamilies; first5xxLine: number | null }
export interface HttpActivity { stepMs: number; bins: HttpActivityBin[] }
export interface HttpDiagnosticRoute {
  method: string;
  path: string;
  requests: number;
  clientErrors: number;
  serverErrors: number;
  notFound: number;
}
type Ranking<T> = { kind: 'exact'; rows: T[] } | { kind: 'limit' };
export interface HttpAccessOverview {
  activity: HttpActivity | null;
  bytes: { total: number; recorded: number };
  serverRoutes: Ranking<HttpDiagnosticRoute>;
  notFoundRoutes: Ranking<HttpDiagnosticRoute>;
  referrers: Ranking<{ label: string; count: number }> & { combined404: number; undeclared: number; unsupported: number };
}

export class HttpActivityAggregator {
  private stepMs = 1000;
  private first = Infinity;
  private last = -Infinity;
  private bins = new Map<number, HttpActivityBin>();

  private bucket(time: number) { return Math.floor(time / this.stepMs) * this.stepMs; }

  private at(bins: Map<number, HttpActivityBin>, time: number) {
    const key = this.bucket(time);
    let bin = bins.get(key);
    if (!bin) {
      bin = { time: key, counts: emptyHttpFamilies(), first5xxLine: null };
      bins.set(key, bin);
    }
    return bin;
  }

  add(time: number, family: HttpStatusFamily, line: number) {
    this.first = Math.min(this.first, time);
    this.last = Math.max(this.last, time);
    const previousStep = this.stepMs;
    while ((this.bucket(this.last) - this.bucket(this.first)) / this.stepMs >= MAX_BUCKETS) this.stepMs *= 2;
    if (this.stepMs !== previousStep) {
      const rebinned = new Map<number, HttpActivityBin>();
      for (const previous of this.bins.values()) {
        const bin = this.at(rebinned, previous.time);
        for (const key of HTTP_STATUS_FAMILIES) bin.counts[key] += previous.counts[key];
        if (previous.first5xxLine !== null) {
          bin.first5xxLine = Math.min(bin.first5xxLine ?? Infinity, previous.first5xxLine);
        }
      }
      this.bins = rebinned;
    }
    const bin = this.at(this.bins, time);
    bin.counts[family]++;
    if (family === '5xx') bin.first5xxLine = Math.min(bin.first5xxLine ?? Infinity, line);
  }

  result(): HttpActivity | null {
    if (!this.bins.size) return null;
    const start = this.bucket(this.first);
    const end = this.bucket(this.last);
    const bins = Array.from({ length: (end - start) / this.stepMs + 1 }, (_, index) => {
      const time = start + index * this.stepMs;
      const bin = this.bins.get(time);
      return { time, counts: bin ? { ...bin.counts } : emptyHttpFamilies(), first5xxLine: bin?.first5xxLine ?? null };
    });
    return { stepMs: this.stepMs, bins };
  }
}

/** Show only the host and path. Never expose credentials, query strings or fragments. */
export function httpReferrerLabel(value: string) {
  if (value.length > HTTP_ACCESS_PATH_LIMIT) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.host + url.pathname : null;
  } catch {
    return null;
  }
}

const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export class HttpAccessOverviewAggregator {
  private readonly activity = new HttpActivityAggregator();
  private readonly routes = new Map<string, HttpDiagnosticRoute>();
  private readonly referrers = new Map<string, number>();
  private routesExceeded = false;
  private referrersExceeded = false;
  private totalBytes = 0;
  private recordedBytes = 0;
  private combined404 = 0;
  private undeclared = 0;
  private unsupported = 0;

  add(entry: LogEntry, status: number, family: HttpStatusFamily, time: number) {
    const { bytes, method, target, referer, variant } = entry.metadata;
    if (typeof bytes === 'number' && bytes >= 0 && Number.isSafeInteger(bytes)) {
      this.totalBytes += bytes;
      this.recordedBytes++;
    }
    if (Number.isFinite(time)) this.activity.add(time, family, entry.lineNumber);

    if (!this.routesExceeded && typeof method === 'string' && isHttpAccessMethod(method)) {
      const path = httpAccessPath(target);
      if (path) {
        const key = method + ' ' + path;
        let row = this.routes.get(key);
        if (!row && (!isHttpAccessPath(path) || this.routes.size >= ROUTE_LIMIT)) {
          this.routesExceeded = true;
          this.routes.clear();
        } else {
          if (!row) {
            row = { method, path, requests: 0, clientErrors: 0, serverErrors: 0, notFound: 0 };
            this.routes.set(key, row);
          }
          row.requests++;
          if (family === '4xx') row.clientErrors++;
          if (family === '5xx') row.serverErrors++;
          if (status === 404) row.notFound++;
        }
      }
    }

    if (status !== 404 || variant !== 'combined') return;
    this.combined404++;
    if (typeof referer !== 'string' || !referer || referer === '-') { this.undeclared++; return; }
    const label = httpReferrerLabel(referer);
    if (!label) { this.unsupported++; return; }
    if (this.referrersExceeded) return;
    if (!this.referrers.has(label) && this.referrers.size >= REFERRER_LIMIT) {
      this.referrersExceeded = true;
      this.referrers.clear();
      return;
    }
    this.referrers.set(label, (this.referrers.get(label) ?? 0) + 1);
  }

  result(): HttpAccessOverview {
    const rank = (field: 'serverErrors' | 'notFound'): Ranking<HttpDiagnosticRoute> =>
      this.routesExceeded ? { kind: 'limit' } : {
        kind: 'exact',
        rows: [...this.routes.values()].filter((route) => route[field] > 0)
          .sort((a, b) => b[field] - a[field] || compareText(a.path, b.path) || compareText(a.method, b.method))
          .slice(0, TOP).map((route) => ({ ...route })),
      };
    const referrers: Ranking<{ label: string; count: number }> = this.referrersExceeded ? { kind: 'limit' } : {
      kind: 'exact',
      rows: [...this.referrers].sort(([a, x], [b, y]) => y - x || compareText(a, b))
        .slice(0, TOP).map(([label, count]) => ({ label, count })),
    };
    return {
      activity: this.activity.result(),
      bytes: { total: this.totalBytes, recorded: this.recordedBytes },
      serverRoutes: rank('serverErrors'),
      notFoundRoutes: rank('notFound'),
      referrers: { ...referrers, combined404: this.combined404, undeclared: this.undeclared, unsupported: this.unsupported },
    };
  }
}
