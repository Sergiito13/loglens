import type { LogEntry, LogMetadataValue, LogParser } from './types';

export const ASPNET_CORE_JSON_FORMAT = 'aspnet-core-json';
export const ASPNET_CORE_JSON_NAME = 'ASP.NET Core / JSON Console';

const levels = new Set(['Trace', 'Debug', 'Information', 'Warning', 'Error', 'Critical']);
const isoTimestamp = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(\.\d{1,7})?(Z|[+-]\d{2}:\d{2})?$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTimestamp(source: string): string | null {
  const match = isoTimestamp.exec(source.trim());
  if (!match) return null;
  const [, date, clock, fraction = '', zone] = match;
  const wallTime = date + 'T' + clock;
  const wall = new Date(wallTime + 'Z');
  if (date.startsWith('0000-') || !Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, 19) !== wallTime) {
    return null;
  }
  if (!zone) return wallTime + fraction;
  if (zone !== 'Z') {
    const hours = Number(zone.slice(1, 3));
    const minutes = Number(zone.slice(4, 6));
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) return null;
  }
  // The graph uses millisecond precision. Keep the formatter's original text
  // separately so seven-digit .NET fractional seconds are not lost.
  const instant = new Date(wallTime + fraction.slice(0, 4) + zone);
  if (!Number.isFinite(instant.getTime()) || instant.getUTCFullYear() < 1 ||
      instant.getUTCFullYear() > 9999) return null;
  return instant.toISOString();
}

export function parseAspnetCoreJsonLine(raw: string, lineNumber: number): LogEntry | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let record: unknown;
  try {
    record = JSON.parse(line) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(record)) return null;

  const {
    EventId: eventId, LogLevel: level, Category: category, Message: message,
    Exception: exception, Timestamp: sourceTimestamp, State: state, Scopes: scopes,
  } = record;

  // Match the native formatter's PascalCase envelope, not generic level/message JSON.
  if (typeof eventId !== 'number' || !Number.isInteger(eventId) ||
      eventId < -2147483648 || eventId > 2147483647 ||
      typeof level !== 'string' || !levels.has(level) ||
      typeof category !== 'string' ||
      (typeof message !== 'string' && !(message === null && typeof exception === 'string')) ||
      (exception !== undefined && typeof exception !== 'string') ||
      (sourceTimestamp !== undefined && typeof sourceTimestamp !== 'string') ||
      (state !== undefined && !isRecord(state)) ||
      (scopes !== undefined && !Array.isArray(scopes))) return null;

  const metadata: Record<string, LogMetadataValue> = { eventId, category };
  if (typeof exception === 'string') metadata.exception = exception;
  if (typeof sourceTimestamp === 'string') metadata.sourceTimestamp = sourceTimestamp;
  if (isRecord(state) && typeof state['{OriginalFormat}'] === 'string') {
    metadata.originalFormat = state['{OriginalFormat}'];
  }
  if (Array.isArray(scopes)) metadata.scopeCount = scopes.length;

  return {
    format: ASPNET_CORE_JSON_FORMAT,
    lineNumber,
    timestamp: typeof sourceTimestamp === 'string' ? parseTimestamp(sourceTimestamp) : null,
    level,
    message: typeof message === 'string' ? message : '',
    metadata,
    raw,
  };
}

export const aspnetCoreJsonParser: LogParser = {
  format: ASPNET_CORE_JSON_FORMAT,
  parseLine: parseAspnetCoreJsonLine,
};
