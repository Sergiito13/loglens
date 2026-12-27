import type { LogEntry } from '../parsers/types';

export const MAX_CLOUDFLARE_CACHE_STATUSES = 64;
const MAX_CACHE_STATUS_CHARS = 64;

interface StatusCount {
  status: number;
  requests: number;
}

export interface CloudflareHostCount {
  host: string;
  requests: number;
  client4xx: number;
  edge5xx: number;
  origin5xx: number;
}

export interface CloudflareFailure {
  line: number;
  timestamp: string;
  host: string;
  path: string;
  rayId: string;
  edge: number;
  origin: number | null;
}

export interface CloudflareHttpSummary {
  hosts: CloudflareHostCount[];
  omittedHosts: number;
  latestFailures: CloudflareFailure[];
  requests: number;
  firstTimestamp: string | null;
  lastTimestamp: string | null;
  edgeStatuses: StatusCount[];
  originStatuses: StatusCount[];
  originMissingStatus: number;
  originZeroStatus: number;
  edge5xxByOrigin: {
    origin5xx: number;
    otherHttpStatus: number;
    zeroStatus: number;
    missingStatus: number;
  };
  cacheStatuses: { status: string; requests: number }[];
  cacheMissingStatus: number;
  /** Present cache statuses not retained because a cardinality or length limit was reached. */
  cacheOmittedStatus: number;
}

function statusCounts(counts: ReadonlyMap<number, number>): StatusCount[] {
  return Array.from(counts, ([status, requests]) => ({ status, requests }))
    .sort((a, b) => a.status - b.status);
}

function increment<T>(counts: Map<T, number>, key: T): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

export class CloudflareHttpAggregator {
  private readonly hosts = new Map<string, CloudflareHostCount>();
  private omittedHosts = 0;
  private readonly latestFailures: CloudflareFailure[] = [];
  private requests = 0;
  private firstTimestamp: string | null = null;
  private lastTimestamp: string | null = null;
  private readonly edge = new Map<number, number>();
  private readonly origin = new Map<number, number>();
  private readonly cache = new Map<string, number>();
  private originMissingStatus = 0;
  private originZeroStatus = 0;
  private cacheMissingStatus = 0;
  private cacheOmittedStatus = 0;
  private readonly edge5xxByOrigin = {
    origin5xx: 0, otherHttpStatus: 0, zeroStatus: 0, missingStatus: 0,
  };

  add(entry: LogEntry): void {
    const { edgeStatus, originStatus, cacheStatus } = entry.metadata;
    if (typeof edgeStatus !== 'number' || entry.timestamp === null) return;

    // The parser emits UTC. Compare fixed-width strings to preserve nanosecond order.
    const time = entry.timestamp.slice(0, 19) + '.' + entry.timestamp.slice(20, -1).padEnd(9, '0') + 'Z';
    if (this.firstTimestamp === null || time < this.firstTimestamp) this.firstTimestamp = time;
    if (this.lastTimestamp === null || time > this.lastTimestamp) this.lastTimestamp = time;

    this.requests++;
    const { host, path, rayId } = entry.metadata;
    if (typeof host === 'string') {
      let group = this.hosts.get(host);
      if (!group && host.length <= 253 && this.hosts.size < 128) {
        group = { host, requests: 0, client4xx: 0, edge5xx: 0, origin5xx: 0 };
        this.hosts.set(host, group);
      }
      if (group) {
        group.requests++;
        if (edgeStatus >= 400 && edgeStatus < 500) group.client4xx++;
        if (edgeStatus >= 500) group.edge5xx++;
        if (typeof originStatus === 'number' && originStatus >= 500) group.origin5xx++;
      } else this.omittedHosts++;
    }
    if (edgeStatus >= 400 || (typeof originStatus === 'number' && originStatus >= 500)) {
      this.latestFailures.push({
        line: entry.lineNumber, timestamp: time,
        host: String(host ?? '').slice(0, 253), path: String(path ?? '').slice(0, 180),
        rayId: String(rayId ?? ''), edge: edgeStatus,
        origin: typeof originStatus === 'number' ? originStatus : null,
      });
      if (this.latestFailures.length > 8) this.latestFailures.shift();
    }
    increment(this.edge, edgeStatus);
    const edge5xx = edgeStatus >= 500;
    if (typeof originStatus !== 'number') {
      this.originMissingStatus++;
      if (edge5xx) this.edge5xxByOrigin.missingStatus++;
    } else if (originStatus === 0) {
      this.originZeroStatus++;
      if (edge5xx) this.edge5xxByOrigin.zeroStatus++;
    } else {
      increment(this.origin, originStatus);
      if (edge5xx) {
        if (originStatus >= 500) this.edge5xxByOrigin.origin5xx++;
        else this.edge5xxByOrigin.otherHttpStatus++;
      }
    }

    if (typeof cacheStatus !== 'string') {
      this.cacheMissingStatus++;
    } else if (this.cache.has(cacheStatus) ||
        (cacheStatus.length <= MAX_CACHE_STATUS_CHARS && this.cache.size < MAX_CLOUDFLARE_CACHE_STATUSES)) {
      increment(this.cache, cacheStatus);
    } else {
      this.cacheOmittedStatus++;
    }
  }

  result(): CloudflareHttpSummary {
    return {
      requests: this.requests,
      hosts: [...this.hosts.values()].sort((a, b) => b.edge5xx - a.edge5xx || b.origin5xx - a.origin5xx || b.requests - a.requests || a.host.localeCompare(b.host)),
      omittedHosts: this.omittedHosts,
      latestFailures: this.latestFailures.slice().reverse(),
      firstTimestamp: this.firstTimestamp,
      lastTimestamp: this.lastTimestamp,
      edgeStatuses: statusCounts(this.edge),
      originStatuses: statusCounts(this.origin),
      originMissingStatus: this.originMissingStatus,
      originZeroStatus: this.originZeroStatus,
      edge5xxByOrigin: { ...this.edge5xxByOrigin },
      cacheStatuses: Array.from(this.cache, ([status, requests]) => ({ status, requests }))
        .sort((a, b) => b.requests - a.requests || (a.status < b.status ? -1 : 1)),
      cacheMissingStatus: this.cacheMissingStatus,
      cacheOmittedStatus: this.cacheOmittedStatus,
    };
  }
}
