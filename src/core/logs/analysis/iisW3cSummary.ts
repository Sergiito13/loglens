import { emptyHttpFamilies, httpStatusFamily, type HttpStatusFamilies } from './httpAccessOverview';
import { LatencyHistogram } from './LatencyHistogram';
import type { LogEntry } from '../parsers/types';

const MAX_KEYS = 256;
interface SlowRoute { method: string; path: string; line: number; samples: number; p95Ms: number }
interface IisCode { status: number; substatus: number | null; count: number }
export interface IisW3cSummary {
  requests: number;
  statusFamilies: HttpStatusFamilies;
  missingStatus: number;
  latencySamples: number;
  p95Ms: number | null;
  slowRoutes: SlowRoute[];
  errorCodes: IisCode[];
  omittedRoutes: number;
  omittedCodes: number;
}

export class IisW3cAggregator {
  private requests = 0;
  private missingStatus = 0;
  private readonly codes = new Map<number, IisCode>();
  private readonly routes = new Map<string, { method: string; path: string; line: number; max: number; latency: LatencyHistogram }>();
  private readonly latency = new LatencyHistogram();
  private readonly statusFamilies = emptyHttpFamilies();
  private omittedRoutes = 0;
  private omittedCodes = 0;

  add({ metadata, lineNumber }: LogEntry) {
    this.requests++;
    const { status, substatus, method, path, durationMs } = metadata;
    if (typeof status === 'number' && status >= 100 && status <= 599) {
      this.statusFamilies[httpStatusFamily(status)]++;
      if (status >= 400) {
        const sub = typeof substatus === 'number' ? substatus : null;
        const key = status * 1001 + (sub ?? 1000);
        const code = this.codes.get(key);
        if (code) code.count++;
        else if (this.codes.size < MAX_KEYS) this.codes.set(key, { status, substatus: sub, count: 1 });
        else this.omittedCodes++;
      }
    } else this.missingStatus++;
    if (typeof durationMs !== 'number' || !Number.isSafeInteger(durationMs) || durationMs < 0) return;
    this.latency.add(durationMs);
    if (typeof method !== 'string' || typeof path !== 'string') return;
    const key = JSON.stringify([method, path]);
    let route = this.routes.get(key);
    if (!route) {
      if (this.routes.size === MAX_KEYS) { this.omittedRoutes++; return; }
      route = { method, path, max: durationMs, line: lineNumber, latency: new LatencyHistogram() };
      this.routes.set(key, route);
    }
    route.latency.add(durationMs);
    if (durationMs > route.max) { route.line = lineNumber; route.max = durationMs; }
  }

  result(): IisW3cSummary {
    return {
      requests: this.requests, missingStatus: this.missingStatus, statusFamilies: { ...this.statusFamilies },
      latencySamples: this.latency.samples, p95Ms: this.latency.p95(),
      errorCodes: [...this.codes.values()].sort((a, b) => b.count - a.count || a.status - b.status ||
        (a.substatus ?? Infinity) - (b.substatus ?? Infinity)).slice(0, 12).map(row => ({ ...row })),
      slowRoutes: [...this.routes.values()].map(({ method, path, line, latency }) => ({
        method, path, line, samples: latency.samples, p95Ms: latency.p95() ?? 0,
      })).sort((a, b) => b.p95Ms - a.p95Ms || b.samples - a.samples || a.line - b.line).slice(0, 10),
      omittedRoutes: this.omittedRoutes, omittedCodes: this.omittedCodes,
    };
  }
}
