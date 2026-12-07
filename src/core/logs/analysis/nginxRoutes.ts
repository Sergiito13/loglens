import type { LogEntry } from '../parsers/types';
import { NGINX_PROBLEM_PATTERNS, type NginxProblemId } from './nginxProblemPatterns';

export interface NginxRoute {
  method: string;
  path: string;
}

export interface NginxRouteSummary extends NginxRoute {
  count: number;
  firstSeen: string | null;
  lastSeen: string | null;
  levelCounts: Record<string, number>;
  patterns: { id: NginxProblemId; count: number }[];
  example: string;
  exampleTruncated: boolean;
}

export type NginxRouteRanking =
  | { status: 'exact'; routes: NginxRouteSummary[] }
  | { status: 'limit' };

const ERROR_LEVELS = new Set(['error', 'crit', 'alert', 'emerg']);
const MAX_ROUTES = 4096;
const MAX_ROUTE_LENGTH = 2048;
const MAX_EXAMPLE = 768;
const RANKING_SIZE = 6;

// Consume quoted context values together, so a request-like string inside
// an upstream URL, a referrer or another quoted value is not a request field.
const CONTEXT_FIELDS = /(?:^|, )([a-z][a-z_ ]*): "((?:[^"\\]|\\.)*)"(?=, |$)/g;
const REQUEST_LINE = /^([!#$%&'*+.^_~A-Za-z0-9\x60|-]+) ([^ \t]+) HTTP\/[0-9]+(?:\.[0-9]+)?$/;
const ABSOLUTE_TARGET = /^https?:\/\/[^/?#]+(\/[^#]*)?(?:\?[^#]*)?$/i;

function extractRoute(entry: LogEntry): { route: NginxRoute; message: string } | null {
  if (entry.format !== 'nginx-error' || !ERROR_LEVELS.has(entry.level) || !entry.message.includes('request: "')) return null;
  for (const field of entry.message.matchAll(CONTEXT_FIELDS)) {
    if (field[1] !== 'request') continue;
    const request = REQUEST_LINE.exec(field[2]);
    if (!request) return null;
    const [, method, target] = request;
    for (const character of target) {
      if (character.charCodeAt(0) <= 32 || character === '\x7f' || character === '#') return null;
    }
    const origin = target.startsWith('/') ? target : null;
    const absolute = origin === null ? ABSOLUTE_TARGET.exec(target) : null;
    if (origin === null && absolute === null) return null; // No path for CONNECT or OPTIONS *.
    const path = (origin ?? absolute?.[1] ?? '/').split('?', 1)[0];
    const message = entry.message.slice(0, field.index).split(/, (?:client|server): /, 1)[0];
    return { route: { method, path }, message };
  }
  return null;
}

export function matchesNginxRoute(entry: LogEntry, route: NginxRoute): boolean {
  const match = extractRoute(entry)?.route;
  return match?.method === route.method && match.path === route.path;
}

type Bucket = Omit<NginxRouteSummary, 'patterns'> & {
  counts: Map<NginxProblemId, number>;
};

export class NginxRouteAggregator {
  private readonly routes = new Map<string, Bucket>();
  private exceeded = false;

  private readonly maxRoutes: number;

  constructor(maxRoutes = MAX_ROUTES) {
    this.maxRoutes = maxRoutes;
  }

  add(entry: LogEntry): void {
    if (this.exceeded) return;
    const match = extractRoute(entry);
    if (!match) return;
    const { route, message } = match;
    const key = route.method + ' ' + route.path;
    let bucket = this.routes.get(key);
    if (!bucket) {
      // Do not display a partial top six as a full-file ranking.
      if (key.length > MAX_ROUTE_LENGTH || this.routes.size >= this.maxRoutes) {
        this.exceeded = true;
        this.routes.clear();
        return;
      }
      bucket = {
        ...route,
        count: 0,
        firstSeen: entry.timestamp,
        lastSeen: entry.timestamp,
        levelCounts: {},
        counts: new Map(),
        example: entry.raw.slice(0, MAX_EXAMPLE),
        exampleTruncated: entry.raw.length > MAX_EXAMPLE,
      };
      this.routes.set(key, bucket);
    }
    bucket.count++;
    bucket.levelCounts[entry.level] = (bucket.levelCounts[entry.level] ?? 0) + 1;
    if (entry.timestamp !== null) {
      if (bucket.firstSeen === null || entry.timestamp < bucket.firstSeen) bucket.firstSeen = entry.timestamp;
      if (bucket.lastSeen === null || entry.timestamp > bucket.lastSeen) bucket.lastSeen = entry.timestamp;
    }
    const pattern = NGINX_PROBLEM_PATTERNS.find(({ test }) => test.test(message));
    if (pattern) bucket.counts.set(pattern.id, (bucket.counts.get(pattern.id) ?? 0) + 1);
  }

  result(): NginxRouteRanking {
    if (this.exceeded) return { status: 'limit' };
    const routes = [...this.routes.values()]
      .sort((a, b) => b.count - a.count || a.method.localeCompare(b.method) || a.path.localeCompare(b.path))
      .slice(0, RANKING_SIZE)
      .map(({ counts, ...route }) => ({
        ...route,
        patterns: [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
      }));
    return { status: 'exact', routes };
  }
}
