import { isPhpError, PHP_ERROR_FORMAT } from '../parsers/phpError.parser';
import type { LogEntry, LogMetadataValue } from '../parsers/types';

const MAX_ERROR_GROUPS = 4096;
const MAX_MESSAGE_LENGTH = 2048;
const MAX_PEAK_BUCKETS = 2048;
const HOUR_MS = 3600000;
const ERROR_LEVELS = new Set(['error', 'err', 'critical', 'crit', 'fatal', 'alert', 'emerg', 'emergency', 'panic', 'severe']);

export interface ReportError {
  message: string;
  level: string;
  count: number;
  first: string | null;
  last: string | null;
  line: number;
  lastLine: number;
  metadata: Record<string, LogMetadataValue>;
}

export interface ReportAnalysis {
  physicalLines: number;
  first: string | null;
  last: string | null;
  levels: Record<string, number>;
  mainError: ReportError | null;
  errorCount: number;
  rankingLimited: boolean;
  peaks: { start: number; count: number }[];
  peakStepMs: number;
  undatedErrors: number;
  hasZonelessDates: boolean;
}

function timeOf(timestamp: string): number {
  return Date.parse(/[Zz]|[+-]\d\d:\d\d$/u.test(timestamp) ? timestamp : timestamp + 'Z');
}

function severity(entry: LogEntry): { level: string; error: boolean } {
  if (entry.format === 'squid-access') {
    const status = Number(entry.metadata.status);
    return { level: entry.level, error: status >= 400 };
  }
  if (entry.format === PHP_ERROR_FORMAT) return { level: entry.level, error: isPhpError(entry.level) };
  const status = entry.metadata.status ?? entry.metadata.edgeStatus ?? entry.metadata.downstreamStatus;
  if (entry.format === 'haproxy-http' && status === 0) return { level: 'HTTP sin respuesta', error: false };
  if (entry.level === 'access' && typeof status === 'number') {
    return { level: `HTTP ${Math.floor(status / 100)}xx`, error: status >= 400 };
  }
  return { level: entry.level, error: ERROR_LEVELS.has(entry.level.toLowerCase()) };
}

/** Streaming whole-file statistics, independent of the retained dashboard preview. */
export class ReportAggregator {
  private physicalLines = 0;
  private first: string | null = null;
  private last: string | null = null;
  private firstTime = Infinity;
  private lastTime = -Infinity;
  private hasZonelessDates = false;
  private readonly levels = new Map<string, number>();
  private readonly errors = new Map<string, ReportError>();
  private rankingLimited = false;
  private errorCount = 0;
  private undatedErrors = 0;
  private stepMs = HOUR_MS;
  private readonly buckets = new Map<number, number>();

  observeLine(line: number) {
    this.physicalLines = Math.max(this.physicalLines, line);
  }

  add(entry: LogEntry) {
    const { level, error } = severity(entry);
    this.levels.set(level, (this.levels.get(level) ?? 0) + 1);
    const time = entry.timestamp === null ? NaN : timeOf(entry.timestamp);
    if (Number.isFinite(time)) {
      if (!/[Zz]|[+-]\d\d:\d\d$/u.test(entry.timestamp!)) this.hasZonelessDates = true;
      if (time < this.firstTime) { this.firstTime = time; this.first = entry.timestamp; }
      if (time > this.lastTime) { this.lastTime = time; this.last = entry.timestamp; }
    }
    if (!error) return;
    this.errorCount++;
    if (Number.isFinite(time)) this.addPeak(time);
    else this.undatedErrors++;
    // Never present an incomplete ranking as the true most frequent error.
    if (this.rankingLimited) return;
    const key = entry.message.length <= MAX_MESSAGE_LENGTH ? JSON.stringify([level, entry.message]) : null;
    let group = key === null ? undefined : this.errors.get(key);
    if (!group) {
      if (key === null || this.errors.size >= MAX_ERROR_GROUPS) {
        this.rankingLimited = true;
        this.errors.clear();
        return;
      }
      const metadata = Object.fromEntries(Object.entries(entry.metadata).filter(([, value]) =>
        typeof value === 'string' || typeof value === 'number').slice(0, 20).map(([name,value]) =>
        [name, typeof value === 'string' ? value.slice(0, 512) : value]));
      group = { message: entry.message, level, count: 0, first: entry.timestamp, last: entry.timestamp, line: entry.lineNumber, lastLine: entry.lineNumber, metadata };
      this.errors.set(key, group);
    }
    group.count++;
    group.lastLine = Math.max(group.lastLine, entry.lineNumber);
    if (Number.isFinite(time)) {
      if (!group.first || time < timeOf(group.first)) group.first = entry.timestamp;
      if (!group.last || time > timeOf(group.last)) group.last = entry.timestamp;
    }
  }

  private addPeak(time: number) {
    const start = Math.floor(time / this.stepMs) * this.stepMs;
    this.buckets.set(start, (this.buckets.get(start) ?? 0) + 1);
    while (this.buckets.size > MAX_PEAK_BUCKETS) {
      this.stepMs *= 2;
      const previous = [...this.buckets];
      this.buckets.clear();
      for (const [key, count] of previous) {
        const bucket = Math.floor(key / this.stepMs) * this.stepMs;
        this.buckets.set(bucket, (this.buckets.get(bucket) ?? 0) + count);
      }
    }
  }

  result(): ReportAnalysis {
    const mainError = [...this.errors.values()].sort((a,b) => b.count - a.count || a.line - b.line)[0] ?? null;
    return {
      physicalLines: this.physicalLines, first: this.first, last: this.last,
      levels: Object.fromEntries(this.levels), mainError, errorCount: this.errorCount,
      rankingLimited: this.rankingLimited,
      peaks: [...this.buckets].map(([start,count]) => ({ start,count }))
        .sort((a,b) => b.count - a.count || a.start - b.start).slice(0, 5),
      peakStepMs: this.stepMs, undatedErrors: this.undatedErrors,
      hasZonelessDates: this.hasZonelessDates,
    };
  }
}

