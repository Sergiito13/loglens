import type { LogEntry, LogParser } from './types';

export const SQL_SERVER_FORMAT = 'sql-server-error';
export const SQL_SERVER_NAME = 'SQL Server ERRORLOG';
const header = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\.(\d{2,3})[ \t]+(Server|Logon|Backup|spid\d{1,5}s?)[ \t]+(.+)$/iu;
const diagnostic = /^Error:\s*(\d{1,10}),\s*Severity:\s*(\d{1,2}),\s*State:\s*(\d{1,3})\.?\s*$/iu;

export function parseSqlServerErrorLine(raw: string, lineNumber: number): LogEntry | null {
  const match = header.exec(raw.replace(/^\uFEFF/u, ''));
  if (!match) return null;
  const [, date, clock, fraction, process, message] = match;
  const timestamp = date + 'T' + clock + '.' + fraction.padEnd(3, '0');
  const wall = new Date(timestamp + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, -1) !== timestamp || date.startsWith('0000')) return null;
  const details = diagnostic.exec(message);
  const severity = details && Number(details[2]) <= 25 && Number(details[3]) <= 255 ? Number(details[2]) : null;
  return {
    format: SQL_SERVER_FORMAT, lineNumber, timestamp, level: severity === null ? 'UNKNOWN' : severity >= 11 ? 'ERROR' : 'INFO',
    message, raw, metadata: { process, spid: /^spid/iu.test(process) ? process.slice(4).replace(/s$/iu, '') : null,
      severity, errorNumber: severity === null ? null : Number(details![1]), state: severity === null ? null : Number(details![3]) },
  };
}

export const sqlServerErrorParser: LogParser = { format: SQL_SERVER_FORMAT, parseLine: parseSqlServerErrorLine };

export function countSqlServerMatches(lines: readonly string[]): number {
  const entries = lines.map((line, i) => parseSqlServerErrorLine(line, i + 1)).filter(entry => entry !== null);
  const signature = entries.some(entry => typeof entry.metadata.spid === 'string' || entry.metadata.severity !== null ||
    /^(?:Microsoft SQL Server\b|SQL Server\b)/iu.test(entry.message));
  return signature ? entries.length : 0;
}
