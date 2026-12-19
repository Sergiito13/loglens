import { HttpAccessRouteAggregator, type HttpAccessRouteRanking } from './httpAccessRoutes';
import { emptyHttpFamilies, HttpAccessOverviewAggregator, httpStatusFamily, type HttpAccessOverview, type HttpStatusFamilies } from './httpAccessOverview';
import type { LogEntry } from '../parsers/types';

export { httpStatusFamily, type HttpStatusFamily } from './httpAccessOverview';
export interface HttpAccessSummary {
  requests: number;
  statusFamilies: HttpStatusFamilies;
  statusCounts: Partial<Record<number, number>>;
  variants: Record<'common' | 'combined', number>;
  firstTime: number | null;
  lastTime: number | null;
  routes: HttpAccessRouteRanking;
  overview: HttpAccessOverview;
}

export class HttpAccessAggregator {
  private readonly routes = new HttpAccessRouteAggregator();
  private readonly overview = new HttpAccessOverviewAggregator();
  private readonly data: Omit<HttpAccessSummary, 'routes' | 'overview'> = {
    requests: 0, statusFamilies: emptyHttpFamilies(),
    statusCounts: {}, variants: { common: 0, combined: 0 }, firstTime: null, lastTime: null,
  };

  add(entry: LogEntry) {
    const { status, variant } = entry.metadata;
    if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) return;
    const data = this.data;
    const time = entry.timestamp ? Date.parse(entry.timestamp) : Number.NaN;
    const family = httpStatusFamily(status);
    data.requests++;
    this.routes.add(entry);
    this.overview.add(entry, status, family, time);
    data.statusCounts[status] = (data.statusCounts[status] ?? 0) + 1;
    data.statusFamilies[family]++;
    if (variant === 'common' || variant === 'combined') data.variants[variant]++;
    if (!Number.isFinite(time)) return;
    if (data.firstTime === null || time < data.firstTime) data.firstTime = time;
    if (data.lastTime === null || time > data.lastTime) data.lastTime = time;
  }

  result(): HttpAccessSummary {
    const { statusFamilies, statusCounts, variants } = this.data;
    return {
      ...this.data,
      statusFamilies: { ...statusFamilies },
      statusCounts: { ...statusCounts },
      variants: { ...variants },
      routes: this.routes.result(),
      overview: this.overview.result(),
    };
  }
}
