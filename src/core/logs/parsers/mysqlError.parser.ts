import type { LogEntry, LogParser } from './types';

export const MYSQL_ERROR_FORMAT = 'mysql-error';
export const MYSQL_ERROR_NAME = 'MySQL / Error log';

// MySQL 8.x traditional log sink: timestamp, thread, label, error code, subsystem, message.
const header = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})\.(\d{6})(Z|[+-]\d{2}:\d{2})[ \t]+(\d{1,20})[ \t]+\[(System|Error|Warning|Note)\][ \t]+\[(MY-\d{6})\][ \t]+\[([A-Za-z][A-Za-z0-9_-]{0,63})\][ \t]+([^\r\n]+)$/u;

export function parseMysqlErrorLine(raw: string, lineNumber: number): LogEntry | null {
  const match = header.exec(raw.trim());
  if (!match) return null;

  const [, local, micros, timezone, threadId, level, errorCode, subsystem, message] = match;
  const wall = local + '.' + micros.slice(0, 3);
  const localDate = new Date(wall + 'Z');
  // Date alone accepts rollover on some invalid calendar dates.
  if (!Number.isFinite(localDate.getTime()) || localDate.toISOString().slice(0, -1) !== wall) return null;

  const utc = timezone === 'Z' ? localDate : new Date(wall + timezone);
  if (!Number.isFinite(utc.getTime()) || utc.getUTCFullYear() < 0 || utc.getUTCFullYear() > 9999) return null;

  return {
    format: MYSQL_ERROR_FORMAT,
    lineNumber,
    timestamp: utc.toISOString(),
    level,
    message,
    raw,
    metadata: {
      errorCode,
      subsystem,
      // Preserve exact thread identifiers and the original microseconds.
      threadId,
      sourceTimestamp: local + '.' + micros + timezone,
      logTimezone: timezone,
    },
  };
}

export const mysqlErrorParser: LogParser = {
  format: MYSQL_ERROR_FORMAT,
  parseLine: parseMysqlErrorLine,
};
