import type { LogEntry, LogParser, LogParseResult } from './types';

export const SPRING_BOOT_FORMAT = 'spring-boot';
export const SPRING_BOOT_NAME = 'Spring Boot / Logback';

// Default Boot text layout, with an optional application and application group.
const headerPattern = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})([.,]\d{3})(Z|[+-]\d{2}:?\d{2})?[ \t]+(TRACE|DEBUG|INFO|WARN|ERROR)[ \t]+(?:(\d+)[ \t]+)?---[ \t]+(?:\[([^\]\r\n]+)\][ \t]+(?:\[([^\]\r\n]+)\][ \t]+)??)??\[([^\]\r\n]+)\][ \t]+(?:\[([a-fA-F0-9 ]{32}-[a-fA-F0-9 ]{16})\][ \t]+)?([\w.$/-]+)[ \t]+:[ \t]?(.*)$/u;
// eslint-disable-next-line no-control-regex -- Match only ANSI color escape sequences.
const ansiSgr = /\u001b\[[0-9;]*m/gu;
const exceptionHead = /^((?:[\w$]+\.)+[\w$]*(?:Exception|Error|Throwable))(?::.*)?$/u;
const frame = /^at\s+\S+\([^)\r\n]*\)(?:\s+~?\[[^\]\r\n]*\])?$/u;
const nested = /^(?:Caused by:|Suppressed:|Wrapped by:)\s+(\S.*)$/u;
const omitted = /^\.\.\. \d+ (?:more|common frames omitted|frames? excluded)$/u;

function clean(raw: string): string {
  return raw.replace(/^\uFEFF/u, '').replace(ansiSgr, '').trim();
}

export function parseSpringBootLine(raw: string, lineNumber: number): LogEntry | null {
  const match = headerPattern.exec(clean(raw));
  if (!match) return null;
  const [, date, time, fraction, zone, level, pid, first, second, thread, correlationId, logger, message] = match;
  const wallTime = date + 'T' + time + fraction.replace(',', '.');
  const wall = new Date(wallTime + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, -1) !== wallTime) return null;
  const instant = zone ? new Date(wallTime + zone) : wall;
  if (!Number.isFinite(instant.getTime()) || !thread.trim()) return null;

  return {
    format: SPRING_BOOT_FORMAT,
    lineNumber,
    timestamp: zone ? instant.toISOString() : wallTime,
    level,
    message,
    raw,
    metadata: {
      thread: thread.trim(),
      logger,
      ...(pid ? { pid } : {}),
      // A single optional bracket can be either the application name or group.
      ...(first?.trim() ? (second ? { application: first.trim() } : { applicationContext: first.trim() }) : {}),
      ...(second?.trim() ? { applicationGroup: second.trim() } : {}),
      ...(correlationId?.trim() && correlationId.trim() !== '-' ? { correlationId: correlationId.trim() } : {}),
    },
  };
}

function traceLine(text: string, started: boolean): boolean {
  return exceptionHead.test(text) || frame.test(text) || nested.test(text) || (started && omitted.test(text));
}

/** The sample scorer and parser agree on what can continue a recognized event. */
export function countSpringBootSampleMatches(lines: readonly string[]): number {
  let matches = 0;
  let attached = false;
  let started = false;
  for (const raw of lines) {
    if (parseSpringBootLine(raw, 1)) {
      matches++;
      attached = true;
      started = false;
    } else if (attached && traceLine(clean(raw), started)) {
      matches++;
      started = true;
    } else {
      attached = false;
    }
  }
  return matches;
}

type SpringBootRecord = { entry: LogEntry; byte: number; nonEmptyLines: number };

interface SpringBootReaderOptions {
  onRecord(record: SpringBootRecord): void;
  onIssue(issue: LogParseResult['issues'][number]): void;
  onTraceLine?(text: string, entry: LogEntry): void;
  maxTraceChars?: number;
}

/** One pending event; discarding preview text does not change counts or line ranges. */
export function createSpringBootRecordReader({
  onRecord, onIssue, onTraceLine, maxTraceChars = Infinity,
}: SpringBootReaderOptions) {
  let pending: SpringBootRecord | undefined;
  let trace: string[] = [];
  let traceChars = 0;
  let traceTruncated = false;
  let endLine = 0;

  function finish() {
    if (!pending) return;
    if (trace.length) pending.entry.metadata.trace = trace.join('\n');
    if (traceTruncated) pending.entry.metadata.traceTruncated = true;
    pending.entry.metadata.endLineNumber = endLine;
    onRecord(pending);
    pending = undefined;
    trace = [];
    traceChars = 0;
    traceTruncated = false;
  }

  /** Return whether the raw line contributes to the nonempty physical-line total. */
  function push(raw: string, lineNumber: number, byte = 0): boolean {
    const text = clean(raw);
    if (!text) return false;
    const entry = parseSpringBootLine(raw, lineNumber);
    if (entry) {
      finish();
      pending = { entry, byte, nonEmptyLines: 1 };
      endLine = lineNumber;
    } else if (pending && traceLine(text, pending.nonEmptyLines > 1)) {
      onTraceLine?.(text, pending.entry);
      const match = exceptionHead.exec(text) ?? exceptionHead.exec(nested.exec(text)?.[1] ?? '');
      if (match) pending.entry.metadata.exceptionClass ??= match[1];
      const addedChars = raw.length + (trace.length ? 1 : 0);
      if (!traceTruncated && traceChars + addedChars <= maxTraceChars) {
        trace.push(raw);
        traceChars += addedChars;
      } else {
        traceTruncated = true;
      }
      pending.nonEmptyLines++;
      endLine = lineNumber;
    } else {
      finish();
      onIssue({ raw, lineNumber, reason: 'Unrecognized or invalid log entry' });
    }
    return true;
  }

  return { push, finish };
}

export function parseSpringBootText(content: string): LogParseResult {
  const entries: LogEntry[] = [];
  const issues: LogParseResult['issues'] = [];
  let totalNonEmptyLines = 0;
  const reader = createSpringBootRecordReader({
    onRecord({ entry }) { entries.push(entry); },
    onIssue(issue) { issues.push(issue); },
  });
  for (const [index, raw] of content.split(/\r\n|\n|\r/u).entries()) {
    if (reader.push(raw, index + 1)) totalNonEmptyLines++;
  }
  reader.finish();
  return { format: SPRING_BOOT_FORMAT, entries, issues, totalNonEmptyLines };
}

export const springBootParser: LogParser = {
  format: SPRING_BOOT_FORMAT,
  parseLine: parseSpringBootLine,
  parseText: parseSpringBootText,
};
