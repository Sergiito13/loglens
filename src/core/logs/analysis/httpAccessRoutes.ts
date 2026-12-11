import type { LogEntry } from '../parsers/types';

export interface HttpAccessRouteCount { path: string; count: number }
export type HttpAccessRouteRanking =
  | { kind: 'exact'; routes: HttpAccessRouteCount[]; withPath: number }
  | { kind: 'limit'; withPath: number };

const MAX_ROUTES = 4096;
const MAX_ROUTE_LENGTH = 2048;
const TOP_ROUTES = 8;

/** Keep the path as logged, without query parameters; do not decode or normalize it. */
export function httpAccessPath(target: unknown): string | null {
  if (typeof target !== 'string') return null;
  if (target.startsWith('/')) return target.split('?', 1)[0];
  const absolute = /^https?:\/\/[^/?#]+(\/[^?#]*)?(?:[?#].*)?$/i.exec(target);
  return absolute ? (absolute[1] ?? '/') : null;
}

export class HttpAccessRouteAggregator {
  private readonly counts = new Map<string, number>();
  private withPath = 0;
  private exceeded = false;

  add(entry: LogEntry) {
    const path = httpAccessPath(entry.metadata.target);
    if (!path) return;
    this.withPath++;
    if (this.exceeded) return;
    if (path.length > MAX_ROUTE_LENGTH || (this.counts.size >= MAX_ROUTES && !this.counts.has(path))) {
      this.exceeded = true;
      this.counts.clear();
      return;
    }
    this.counts.set(path, (this.counts.get(path) ?? 0) + 1);
  }

  result(): HttpAccessRouteRanking {
    if (this.exceeded) return { kind: 'limit', withPath: this.withPath };
    const routes = [...this.counts]
      .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0))
      .slice(0, TOP_ROUTES)
      .map(([path, count]) => ({ path, count }));
    return { kind: 'exact', routes, withPath: this.withPath };
  }
}
