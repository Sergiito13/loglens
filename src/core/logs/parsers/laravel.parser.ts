import type { LogEntry, LogParser, LogParseResult } from './types';
import { extractLaravelException } from './laravelException';

export const LARAVEL_FORMAT = 'laravel';
export const LARAVEL_NAME = 'Laravel / Monolog';

const headerPattern =
  /^\[(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\] ([\w.-]+)\.(DEBUG|INFO|NOTICE|WARNING|ERROR|CRITICAL|ALERT|EMERGENCY):[ \t]+(\S.*)$/u;
const standardChannels = new Set([
  'laravel', 'local', 'production', 'staging', 'testing', 'development',
]);
const traceStart = /^\[(?:stacktrace|previous exception|object)\](?:\s|$)/u;
const traceFrame = /^#\d+\s+(?:\{main\}|\[internal function\]:|.+\(\d+\):)/u;
const traceEnd = /^"?\}(?:\s+\[\])?$/u;
const frameworkMarker = /(?:\bIlluminate\\|[/\\]laravel[/\\]framework[/\\])/iu;

export function parseLaravelLine(line: string, lineNumber: number): LogEntry | null {
  const match = headerPattern.exec(line.trim());
  if (!match) return null;
  const [, day, time, channel, level, body] = match;
  const timestamp = day + 'T' + time;
  // Validate the calendar without adding a timezone to the value we expose.
  const instant = new Date(timestamp + 'Z');
  if (Number.isNaN(instant.getTime()) || instant.toISOString().slice(0, 19) !== timestamp) {
    return null;
  }

  const contextStart = body.indexOf(' {"exception":"[object] ');
  const exception = extractLaravelException(contextStart === -1 ? body : body.slice(contextStart));
  return {
    format: LARAVEL_FORMAT,
    lineNumber,
    timestamp,
    level,
    message: contextStart === -1 ? body : body.slice(0, contextStart),
    raw: line,
    metadata: {
      channel,
      ...(exception ? { exceptionClass: exception.exceptionClass } : {}),
      ...(exception?.location ? {
        exceptionPath: exception.location.path, exceptionLine: exception.location.line,
      } : {}),
    },
  };
}

function isTraceLine(line: string, hasTrace: boolean): boolean {
  const text = line.trim();
  return traceStart.test(text) || traceFrame.test(text) || (hasTrace && traceEnd.test(text));
}

/**
 * Score physical lines, but only count frames attached to a valid header.
 * Monolog is shared by other applications: generic channels alone are ambiguous.
 */
export function countLaravelSampleMatches(lines: readonly string[]): number {
  let matches = 0;
  let hasIdentity = false;
  let attached = false;
  let hasTrace = false;

  for (const line of lines) {
    const header = parseLaravelLine(line, 1);
    if (header) {
      matches++;
      attached = true;
      hasTrace = false;
      hasIdentity ||= standardChannels.has(String(header.metadata.channel)) || frameworkMarker.test(line);
    } else if (attached && isTraceLine(line, hasTrace)) {
      matches++;
      hasIdentity ||= frameworkMarker.test(line);
      hasTrace = true;
      if (traceEnd.test(line.trim())) attached = false;
    } else {
      attached = false;
    }
  }

  return hasIdentity ? matches : 0;
}

type LaravelRecord = {
  entry: LogEntry;
  byte: number;
  nonEmptyLines: number;
};

type LaravelReaderOptions = {
  onRecord(record: LaravelRecord): void;
  onIssue(issue: LogParseResult['issues'][number]): void;
  maxTraceChars?: number;
};

/** One pending record; a bounded trace preview never affects event or line counts. */
export function createLaravelRecordReader({
  onRecord, onIssue, maxTraceChars = Infinity,
}: LaravelReaderOptions) {
  let pending: LaravelRecord | undefined;
  let endLine = 0;
  let hasTrace = false;
  let traceTruncated = false;
  let trace: string[] = [];
  let traceChars = 0;
  let gap: string[] = [];
  let gapChars = 0;
  let gapTruncated = false;

  function append(raw: string) {
    if (traceTruncated || traceChars + raw.length + 1 > maxTraceChars) {
      traceTruncated = true;
      return;
    }
    trace.push(raw);
    traceChars += raw.length + 1;
  }

  function flush() {
    if (!pending) return;
    if (trace.length > 0) pending.entry.metadata.trace = trace.join('\n');
    if (traceTruncated) pending.entry.metadata.traceTruncated = true;
    pending.entry.metadata.endLineNumber = endLine;
    onRecord(pending);
    pending = undefined;
    trace = [];
    gap = [];
    traceChars = gapChars = 0;
    hasTrace = traceTruncated = gapTruncated = false;
  }

  function push(raw: string, lineNumber: number, byte = 0) {
    if (!raw.trim()) {
      if (pending && !traceTruncated && !gapTruncated) {
        const chars = raw.length + 1;
        if (traceChars + gapChars + chars <= maxTraceChars) {
          gap.push(raw);
          gapChars += chars;
        } else {
          gapTruncated = true;
        }
      }
      return;
    }

    const header = parseLaravelLine(raw, lineNumber);
    if (header) {
      flush();
      pending = { entry: header, byte, nonEmptyLines: 1 };
      endLine = lineNumber;
    } else if (pending && isTraceLine(raw, hasTrace)) {
      // Only include a blank gap if a recognized continuation follows it.
      for (const blank of gap) append(blank);
      traceTruncated ||= gapTruncated;
      gap = [];
      gapChars = 0;
      gapTruncated = false;
      append(raw);
      hasTrace = true;
      pending.nonEmptyLines++;
      endLine = lineNumber;
      if (traceEnd.test(raw.trim())) flush();
    } else {
      flush();
      onIssue({ lineNumber, raw, reason: 'Unrecognized or invalid log entry' });
    }
  }

  return { push, finish: flush };
}

export function parseLaravelText(content: string): LogParseResult {
  const entries: LogEntry[] = [];
  const issues: LogParseResult['issues'] = [];
  let totalNonEmptyLines = 0;
  const reader = createLaravelRecordReader({
    onRecord({ entry, nonEmptyLines }) {
      entries.push(entry);
      totalNonEmptyLines += nonEmptyLines;
    },
    onIssue(issue) {
      issues.push(issue);
      totalNonEmptyLines++;
    },
  });
  const lines = content.replace(/^\uFEFF/u, '').split(/\r\n|\n|\r/u);
  for (const [index, raw] of lines.entries()) reader.push(raw, index + 1);
  reader.finish();
  return { format: LARAVEL_FORMAT, entries, issues, totalNonEmptyLines };
}

export const laravelParser: LogParser = {
  format: LARAVEL_FORMAT,
  parseLine: parseLaravelLine,
  parseText: parseLaravelText,
};
