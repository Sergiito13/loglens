import type { LogEntry } from '../parsers/types';

export type HttpStatusFamily = `${1 | 2 | 3 | 4 | 5}xx`;
export interface HttpAccessSummary {
  requests: number;
  statusFamilies: Record<HttpStatusFamily, number>;
  statusCounts: Partial<Record<number, number>>;
  variants: Record<'common' | 'combined', number>;
  firstTime: number | null;
  lastTime: number | null;
}

export function httpStatusFamily(status: number): HttpStatusFamily {
  return `${Math.trunc(status / 100)}xx` as HttpStatusFamily;
}

export class HttpAccessAggregator {
  private readonly data: HttpAccessSummary = {
    requests: 0, statusFamilies: { '1xx': 0, '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
    statusCounts: {}, variants: { common: 0, combined: 0 }, firstTime: null, lastTime: null,
  };

  add(entry: LogEntry) {
    const { status, variant } = entry.metadata;
    if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) return;
    const data = this.data;
    data.requests++;
    data.statusCounts[status] = (data.statusCounts[status] ?? 0) + 1;
    data.statusFamilies[httpStatusFamily(status)]++;
    if (variant === 'common' || variant === 'combined') data.variants[variant]++;
    if (!entry.timestamp) return;
    const time = Date.parse(entry.timestamp);
    if (!Number.isFinite(time)) return;
    if (data.firstTime === null || time < data.firstTime) data.firstTime = time;
    if (data.lastTime === null || time > data.lastTime) data.lastTime = time;
  }

  result(): HttpAccessSummary {
    const { statusFamilies, statusCounts, variants } = this.data;
    return { ...this.data, statusFamilies: { ...statusFamilies }, statusCounts: { ...statusCounts }, variants: { ...variants } };
  }
}
