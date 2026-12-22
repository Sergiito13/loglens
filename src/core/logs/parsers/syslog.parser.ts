import { readSyslog, SYSLOG_FORMAT } from './syslogSyntax';
import type { LogEntry, LogParser } from './types';

export const SYSLOG_LEVELS = ['EMERGENCY', 'ALERT', 'CRITICAL', 'ERROR', 'WARNING', 'NOTICE', 'INFO', 'DEBUG', 'UNKNOWN'] as const;
export const SYSLOG_FACILITIES = [
  'kern', 'user', 'mail', 'daemon', 'auth', 'syslog', 'lpr', 'news',
  'uucp', 'clock', 'authpriv', 'ftp', 'ntp', 'audit', 'alert', 'clock2',
  'local0', 'local1', 'local2', 'local3', 'local4', 'local5', 'local6', 'local7',
] as const;

export function parseSyslogLine(raw: string, lineNumber: number): LogEntry | null {
  const row = readSyslog(raw);
  if (!row) return null;
  const severity = row.priority === null ? null : row.priority % 8;
  const facility = row.priority === null ? null : Math.floor(row.priority / 8);
  return {
    format: SYSLOG_FORMAT, lineNumber, timestamp: row.timestamp, level: severity === null ? 'UNKNOWN' : SYSLOG_LEVELS[severity],
    message: row.message, raw,
    metadata: {
      variant: row.variant, priority: row.priority, severity, facility,
      facilityName: facility === null ? null : SYSLOG_FACILITIES[facility],
      sourceTimestamp: row.sourceTimestamp, host: row.host, app: row.app, procId: row.procId,
      msgId: row.msgId, structuredData: row.structuredData,
    },
  };
}

export const syslogParser: LogParser = { format: SYSLOG_FORMAT, parseLine: parseSyslogLine };
