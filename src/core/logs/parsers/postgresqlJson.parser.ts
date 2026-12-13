import type { LogEntry, LogMetadataValue, LogParser } from './types';

export const POSTGRESQL_JSON_FORMAT = 'postgresql-jsonlog';
export const POSTGRESQL_JSON_NAME = 'PostgreSQL / JSON log';

const nativeTime = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3}) +([A-Za-z][A-Za-z0-9_+/-]{0,31}|[+-]\d{2}(?::?\d{2})?)$/u;
const offsetPattern = /^([+-])(\d{2})(?::?(\d{2}))?$/u;
const sessionPattern = /^[0-9a-f]{1,16}\.[0-9a-f]{1,8}$/u;
const statePattern = /^[A-Z0-9]{5}$/u;
const severityPattern = /^[\p{L}][\p{L}\p{M}0-9 -]{0,63}$/u;

function parseTimestamp(source: string) {
  const match = nativeTime.exec(source);
  if (!match) return null;
  const [, date, clock, timezone] = match;
  const local = date + 'T' + clock;
  const wall = new Date(local + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, -1) !== local) return null;
  if (timezone === 'UTC' || timezone === 'GMT') return { timestamp: wall.toISOString(), timezone };
  const numeric = offsetPattern.exec(timezone);
  if (!numeric) {
    // Abbreviations such as CST are not uniquely mapped to a UTC offset.
    return { timestamp: local, timezone };
  }
  const [, sign, hours, minutes = '00'] = numeric;
  if (Number(hours) > 23 || Number(minutes) > 59) return null;
  const utc = new Date(local + sign + hours + ':' + minutes);
  if (!Number.isFinite(utc.getTime()) || utc.getUTCFullYear() < 0 || utc.getUTCFullYear() > 9999) return null;
  return { timestamp: utc.toISOString(), timezone };
}

const stringFields = {
  user: 'user',
  dbname: 'database',
  remote_host: 'remoteHost',
  application_name: 'applicationName',
  backend_type: 'backendType',
  detail: 'detail',
  hint: 'hint',
  context: 'context',
  statement: 'statement',
  internal_query: 'internalQuery',
} as const;

const integerFields = {
  pid: 'pid',
  remote_port: 'remotePort',
  cursor_position: 'cursorPosition',
} as const;

export function parsePostgresqlJsonLine(raw: string, lineNumber: number): LogEntry | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let record: Record<string, unknown>;
  try {
    record = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const {
    timestamp: sourceTimestamp, session_id: sessionId, line_num: sessionLine,
    error_severity: severity, state_code: sqlState, message,
  } = record;

  // Native jsonlog always emits a hex session ID and per-process line number.
  // PID, user, database and state_code can be absent, even in valid server logs.
  if (typeof sourceTimestamp !== 'string' || typeof sessionId !== 'string' ||
      !sessionPattern.test(sessionId) || typeof sessionLine !== 'number' ||
      !Number.isSafeInteger(sessionLine) || sessionLine < 1 ||
      typeof severity !== 'string' || !severityPattern.test(severity) ||
      typeof message !== 'string' ||
      (sqlState !== undefined && (typeof sqlState !== 'string' || !statePattern.test(sqlState)))) return null;

  const time = parseTimestamp(sourceTimestamp);
  if (!time) return null;

  const metadata: Record<string, LogMetadataValue> = {
    sessionId, sessionLine, sourceTimestamp, logTimezone: time.timezone,
  };
  if (typeof sqlState === 'string') metadata.sqlState = sqlState;
  for (const [source, target] of Object.entries(stringFields)) {
    const value = record[source];
    if (typeof value === 'string') metadata[target] = value;
  }
  for (const [source, target] of Object.entries(integerFields)) {
    const value = record[source];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) metadata[target] = value;
  }
  return {
    format: POSTGRESQL_JSON_FORMAT, lineNumber, timestamp: time.timestamp, level: severity, message, metadata, raw,
  };
}

export const postgresqlJsonParser: LogParser = {
  format: POSTGRESQL_JSON_FORMAT,
  parseLine: parsePostgresqlJsonLine,
};
