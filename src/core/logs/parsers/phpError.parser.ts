import type { LogEntry, LogMetadataValue, LogParseIssue, LogParser, LogParseResult } from './types';

export const PHP_ERROR_FORMAT = 'php-error';
export const PHP_ERROR_NAME = 'PHP Error Log';
export const PHP_ERROR_LEVELS = ['Fatal error', 'Parse error', 'Recoverable fatal error', 'Catchable fatal error',
  'Warning', 'Notice', 'Deprecated', 'Strict Standards'] as const;
const fatalLevels = new Set<string>(PHP_ERROR_LEVELS.slice(0, 4));
export const isPhpError = (level: string): boolean => fatalLevels.has(level);
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const header = /^\[(\d{2})-([A-Z][a-z]{2})-(\d{4}) (\d{2}:\d{2}:\d{2})(?: ([A-Za-z][A-Za-z0-9_+/-]{0,63}|[+-]\d{2}:?\d{2}))?\][ \t]+(.*)$/u;
const diagnostic = /^PHP (Fatal error|Parse error|Recoverable fatal error|Catchable fatal error|Warning|Notice|Deprecated|Strict Standards):[ \t]*(.+)$/u;
const explicitLocation = /(?: in |^thrown in )((?:\/|[A-Za-z]:[\\/]|\\\\).+?|Unknown|Command line code)(?: on line |:)(\d{1,10})[ \t]*$/u;
const clean = (line: string) => line.replace(/^\uFEFF/u, '');
const frame = /^#\d{1,10}[ \t]+.+$/u;
const thrown = /^thrown in .+ on line \d{1,10}$/u;

function parsePrefix(raw: string) {
  const match = header.exec(clean(raw));
  if (!match) return null;
  const [, day, month, year, time, zone, body] = match;
  const monthNumber = months.indexOf(month) + 1;
  if (!monthNumber || +year < 1970) return null;
  const wall = year + '-' + String(monthNumber).padStart(2, '0') + '-' + day + 'T' + time;
  const date = new Date(wall + 'Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== wall) return null;
  const offset = /^([+-])(\d{2}):?(\d{2})$/u.exec(zone ?? '');
  let timestamp = wall;
  if (zone === 'UTC' || zone === 'GMT') timestamp += 'Z';
  else if (offset) {
    if (+offset[2] > 23 || +offset[3] > 59) return null;
    const utc = new Date(wall + offset[1] + offset[2] + ':' + offset[3]);
    if (!Number.isFinite(utc.getTime())) return null;
    timestamp = utc.toISOString();
  }
  return { timestamp, timezone: zone ?? '', body };
}

function location(value: string): Record<string, LogMetadataValue> {
  const match = explicitLocation.exec(value.trim());
  return match && match[1].length <= 4096
    ? { sourceFile: match[1], sourceLine: +match[2] }
    : {};
}

export function parsePhpErrorLine(raw: string, lineNumber: number): LogEntry | null {
  const prefix = parsePrefix(raw);
  if (!prefix) return null;
  const match = diagnostic.exec(prefix.body);
  if (!match || !match[2].trim()) return null;
  const [, level, message] = match;
  const exception = /^Uncaught ((?:[\p{L}_][\p{L}\p{N}_]*\\)*[\p{L}_][\p{L}\p{N}_]*)(?=:| in )/u.exec(message)?.[1];
  return { format: PHP_ERROR_FORMAT, lineNumber, level, timestamp: prefix.timestamp, message, raw,
    metadata: { logTimezone: prefix.timezone, ...location(message), ...(exception ? { exceptionClass: exception } : {}) } };
}

interface PhpRecord {
  entry: LogEntry;
  byte: number;
  nonEmptyLines: number;
}
interface ReaderOptions {
  onRecord(record: PhpRecord): void;
  onIssue(issue: LogParseIssue): void;
  onTraceLine?(text: string, entry: LogEntry): void;
  maxTraceChars?: number;
}

/** One pending fatal record, explicit Stack trace marker, contiguous numbered frames.
 * A blank, unrelated line or new diagnostic closes the record. */
export function createPhpErrorRecordReader({ onRecord, onIssue, onTraceLine, maxTraceChars = 32 * 1024 }: ReaderOptions) {
  let pending: PhpRecord | undefined;
  let started = false;
  let endLine = 0;
  let trace: string[] = [];
  let chars = 0;
  let clipped = false;

  function finish() {
    if (!pending) return;
    if (trace.length) pending.entry.metadata.trace = trace.join('\n');
    if (clipped) pending.entry.metadata.traceTruncated = true;
    pending.entry.metadata.endLineNumber = endLine;
    onRecord(pending);
    pending = undefined;
    started = false;
    trace = [];
    chars = 0;
    clipped = false;
  }

  function push(raw: string, lineNumber: number, byte = 0): boolean {
    const text = clean(raw).trim();
    if (!text) {
      finish();
      return false;
    }
    const entry = parsePhpErrorLine(raw, lineNumber);
    if (entry) {
      finish();
      pending = { entry, byte, nonEmptyLines: 1 };
      endLine = lineNumber;
      return true;
    }
    const prefix = parsePrefix(raw);
    // Native prefixed continuations must share the exact logged timestamp and timezone.
    const matchingPrefix = !prefix || (pending?.entry.timestamp === prefix.timestamp &&
      pending?.entry.metadata.logTimezone === prefix.timezone);
    const line = (prefix?.body ?? text).trim().replace(/^PHP (?:[ \t]+)?(?=Stack trace:|#\d|thrown in )/u, '');
    const marker = line === 'Stack trace:';
    const terminal = thrown.test(line);
    if (pending && isPhpError(pending.entry.level) && matchingPrefix &&
        ((!started && marker) || (started && (frame.test(line) || terminal)))) {
      started = true;
      endLine = lineNumber;
      pending.nonEmptyLines++;
      onTraceLine?.(raw, pending.entry);
      if (terminal && !pending.entry.metadata.sourceFile) Object.assign(pending.entry.metadata, location(line));
      const added = raw.length + (trace.length ? 1 : 0);
      if (!clipped && chars + added <= maxTraceChars) {
        trace.push(raw);
        chars += added;
      } else clipped = true;
      if (terminal) finish();
      return true;
    }
    finish();
    onIssue({ lineNumber, raw, reason: 'Unrecognized or invalid PHP diagnostic' });
    return true;
  }
  return { push, finish };
}

export function countPhpErrorSampleMatches(lines: readonly string[]): number {
  let count = 0;
  const reader = createPhpErrorRecordReader({ maxTraceChars: 0,
    onRecord({ nonEmptyLines }) { count += nonEmptyLines; }, onIssue() { /* Ignore unmatched samples. */ },
  });
  for (const [index, raw] of lines.entries()) reader.push(raw, index + 1);
  reader.finish();
  return count;
}

export function parsePhpErrorText(content: string): LogParseResult {
  const entries: LogEntry[] = [];
  const issues: LogParseIssue[] = [];
  let totalNonEmptyLines = 0;
  const reader = createPhpErrorRecordReader({ onRecord({ entry }) { entries.push(entry); },
    onIssue(issue) { issues.push(issue); } });
  for (const [index, raw] of content.split(/\r\n|\n|\r/u).entries())
    if (reader.push(raw, index + 1)) totalNonEmptyLines++;
  reader.finish();
  return { format: PHP_ERROR_FORMAT, entries, issues, totalNonEmptyLines };
}

export const phpErrorParser: LogParser = {
  format: PHP_ERROR_FORMAT, parseLine: parsePhpErrorLine, parseText: parsePhpErrorText,
};
