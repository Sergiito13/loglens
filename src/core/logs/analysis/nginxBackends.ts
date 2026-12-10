import type { LogEntry } from '../parsers/types';

export type NginxBackendFilter = { level: string; backend: string };
export type NginxBackendRanking =
  | { status: 'exact'; top: { backend: string; count: number }[]; other: number; missing: number }
  | { status: 'limit'; missing: number };

const MAX_BACKENDS = 1024;
const MAX_TARGET_LENGTH = 2048;
const CONTEXT = /(?:^|, )([a-z][a-z_ ]*): "((?:[^"\\]|\\.)*)"(?=, |$)/g;
const ENDPOINT = /^(?:(?:[a-z][a-z0-9+.-]*):\/\/)?(\[[0-9a-f:.]+\](?::\d+)?|[a-z0-9_.-]+(?::\d+)?)(?=[/?#]|$)/i;

/** Group by the endpoint Nginx logs, not the request path or referrer. */
export function nginxBackend(entry: LogEntry): string | null {
  if (entry.format !== 'nginx-error' || !entry.message.includes('upstream: "')) return null;
  for (const [, field, target] of entry.message.matchAll(CONTEXT)) {
    if (field !== 'upstream') continue;
    const value = target.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    if (value.startsWith('unix:/')) {
      const suffix = value.indexOf(':/', 'unix:/'.length);
      return suffix < 0 ? value : value.slice(0, suffix);
    }
    const match = ENDPOINT.exec(value);
    return match?.[1].toLowerCase() ?? null;
  }
  return null;
}

export function matchesNginxBackend(entry: LogEntry, filter: NginxBackendFilter): boolean {
  return entry.level === filter.level && nginxBackend(entry) === filter.backend;
}

export class NginxBackendAggregator {
  private readonly counts = new Map<string, number>();
  private missing = 0;
  private exceeded = false;

  add(entry: LogEntry) {
    const backend = nginxBackend(entry);
    if (!backend) {
      this.missing++;
    } else if (!this.exceeded) {
      if (backend.length > MAX_TARGET_LENGTH || (this.counts.size >= MAX_BACKENDS && !this.counts.has(backend))) {
        this.exceeded = true;
        this.counts.clear();
        return;
      }
      this.counts.set(backend, (this.counts.get(backend) ?? 0) + 1);
    }
  }

  result(): NginxBackendRanking {
    if (this.exceeded) return { status: 'limit', missing: this.missing };
    const sorted = [...this.counts]
      .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0));
    return {
      status: 'exact',
      top: sorted.slice(0, 3).map(([backend, count]) => ({ backend, count })),
      other: sorted.slice(3).reduce((sum, [, count]) => sum + count, 0),
      missing: this.missing,
    };
  }
}
