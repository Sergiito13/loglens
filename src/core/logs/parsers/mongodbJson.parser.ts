import type { LogEntry, LogMetadataValue, LogParser } from './types';

export const MONGODB_JSON_FORMAT = 'mongodb-json';
export const MONGODB_JSON_NAME = 'MongoDB / JSON log';
export const MONGODB_LEVELS = ['FATAL', 'ERROR', 'WARNING', 'INFO', 'DEBUG'] as const;
const MAX_LINE_CHARS = 1024 * 1024;
const timestampPattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:?\d{2})$/u;
const componentPattern = /^(?:[A-Z][A-Z0-9_]{0,31}|-)$/u;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function levelOf(code: string): string | null {
  switch (code) {
    case 'F': return 'FATAL';
    case 'E': return 'ERROR';
    case 'W': return 'WARNING';
    case 'I': return 'INFO';
    default: return /^D[1-5]?$/u.test(code) ? 'DEBUG' : null;
  }
}

function utcTimestamp(source: string): string | null {
  const match = timestampPattern.exec(source);
  if (!match || match[1].startsWith('0000')) return null;
  const local = match[1] + '.' + (match[2] ?? '').padEnd(3, '0');
  const wall = new Date(local + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString() !== local + 'Z') return null;
  const offset = match[3].replace(/^([+-]\d{2})(\d{2})$/u, '$1:$2');
  if (offset !== 'Z' && (Number(offset.slice(1, 3)) > 23 || Number(offset.slice(4)) > 59)) return null;
  const utc = new Date(local + offset);
  if (!Number.isFinite(utc.getTime()) || utc.getUTCFullYear() < 1 || utc.getUTCFullYear() > 9999) return null;
  return utc.toISOString();
}

export function isMongoError(level: string): boolean {
  return level === 'ERROR' || level === 'FATAL';
}

/** Recognize native MongoDB structured diagnostics rather than arbitrary JSON or profiler exports. */
export function parseMongodbJsonLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > MAX_LINE_CHARS) return null;
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let value: unknown;
  try { value = JSON.parse(line); } catch { return null; }
  if (!object(value)) return null;
  const { t, s, c, id, ctx, msg, svc, attr } = value;
  if (!object(t) || typeof t.$date !== 'string' || typeof s !== 'string' || typeof c !== 'string' ||
      !componentPattern.test(c) || typeof id !== 'number' || !Number.isSafeInteger(id) || id < 0 ||
      typeof ctx !== 'string' || typeof msg !== 'string' ||
      (attr !== undefined && !object(attr))) return null;
  const level = levelOf(s);
  const timestamp = utcTimestamp(t.$date);
  if (!level || !timestamp) return null;
  const metadata: Record<string, LogMetadataValue> = { severityCode: s, component: c, eventId: id, context: ctx, sourceTimestamp: t.$date };
  if (typeof svc === 'string') metadata.service = svc;
  if (object(value.truncated)) metadata.serverTruncated = true;
  if (object(attr)) {
    if (typeof attr.ns === 'string') metadata.namespace = attr.ns;
    if (typeof attr.planSummary === 'string') metadata.planSummary = attr.planSummary;
    if (typeof attr.durationMillis === 'number' && Number.isSafeInteger(attr.durationMillis) && attr.durationMillis >= 0) {
      metadata.durationMillis = attr.durationMillis;
    }
    for (const key of ['keysExamined', 'docsExamined', 'nreturned'] as const) {
      const count = attr[key];
      if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) metadata[key] = count;
    }
  }
  // MongoDB chooses what to log according to verbosity, thresholds and sampling.
  // Do not infer this marker from arbitrary message text, durations or severity.
  metadata.slowQuery = msg === 'Slow query';
  return { format: MONGODB_JSON_FORMAT, lineNumber, timestamp, level, message: msg, metadata, raw };
}

export const mongodbJsonParser: LogParser = { format: MONGODB_JSON_FORMAT, parseLine: parseMongodbJsonLine };
