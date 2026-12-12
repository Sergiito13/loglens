import type { LogEntry } from '../parsers/types';

export const MAX_CLOUDFLARE_CACHE_STATUSES = 64;
const MAX_CACHE_STATUS_CHARS = 64;

interface StatusCount {
  status: number;
  requests: number;
}

export interface CloudflareHttpSummary {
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
