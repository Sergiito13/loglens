import type { LogEntry, LogParser, LogParseResult } from './types';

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
  const exception = /\[object\] \(([A-Za-z_][\w\\]*)(?=\(code:|\s*:)/u.exec(body)?.[1];
  return {
    format: LARAVEL_FORMAT,
    lineNumber,
    timestamp,
    level,
    message: contextStart === -1 ? body : body.slice(0, contextStart),
    raw: line,
    metadata: {
      channel,
      ...(exception ? { exceptionClass: exception.replace(/\\+/gu, '\\') } : {}),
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

export function parseLaravelText(content: string): LogParseResult {
  const entries: LogEntry[] = [];
  const issues: LogParseResult['issues'] = [];
  let totalNonEmptyLines = 0;
  let pending: LogEntry | undefined;
  let trace: string[] = [];
  let endLine = 0;
  let blankLines: string[] = [];

  function flush() {
    if (!pending) return;
    if (trace.length > 0) pending.metadata.trace = trace.join('\n');
    pending.metadata.endLineNumber = endLine;
    entries.push(pending);
    pending = undefined;
    trace = [];
    blankLines = [];
  }

  const lines = content.replace(/^\uFEFF/u, '').split(/\r\n|\n|\r/u);
  for (const [index, raw] of lines.entries()) {
    const lineNumber = index + 1;
    if (!raw.trim()) {
      if (pending) blankLines.push(raw);
      continue;
    }
    totalNonEmptyLines++;
    const header = parseLaravelLine(raw, lineNumber);
    if (header) {
      flush();
      pending = header;
      endLine = lineNumber;
    } else if (pending && isTraceLine(raw, trace.length > 0)) {
      // A blank line belongs to the event only if followed by a recognized continuation.
      for (const blank of blankLines) trace.push(blank);
      blankLines = [];
      trace.push(raw);
      endLine = lineNumber;
      if (traceEnd.test(raw.trim())) flush();
    } else {
      flush();
      issues.push({ lineNumber, raw, reason: 'Unrecognized or invalid log entry' });
    }
  }
  flush();

  return { format: LARAVEL_FORMAT, entries, issues, totalNonEmptyLines };
}

export const laravelParser: LogParser = {
  format: LARAVEL_FORMAT,
  parseLine: parseLaravelLine,
  parseText: parseLaravelText,
};
