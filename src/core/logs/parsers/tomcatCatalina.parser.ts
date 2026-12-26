import type { LogEntry, LogParser, LogParseResult } from './types';
import { createJavaTraceRecordReader, type JavaTraceReaderOptions } from './javaTraceReader';

export const TOMCAT_CATALINA_FORMAT = 'tomcat-catalina';
export const TOMCAT_CATALINA_NAME = 'Apache Tomcat / Catalina';
export const TOMCAT_LEVELS = ['SEVERE', 'WARNING', 'INFO', 'CONFIG', 'FINE', 'FINER', 'FINEST'] as const;

// JULI OneLineFormatter default English date and level, then [thread], source class.method and escaped message.
// The source must have a qualified class and method. Custom time formats/localized levels are deliberately excluded.
const header = /^(\d{2})-([A-Za-z]{3})-(\d{4}) (\d{2}:\d{2}:\d{2}\.\d{3})[ \t]+(SEVERE|WARNING|INFO|CONFIG|FINE|FINER|FINEST)[ \t]+\[([^\]\r\n]+)\][ \t]+((?:[\w$]+\.)+[\w$]+)\.([\w$<>]+)(?:[ \t](.*))?$/u;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const containerSource = /^org\.apache\.(?:catalina|coyote|tomcat|jasper|naming|juli)\./u;
const exceptionHead = /^((?:[\w$]+\.)+[\w$]*(?:Exception|Error|Throwable))(?::.*)?$/u;
const frame = /^at\s+\S+\([^\r\n)]*\)$/u;
const nested = /^(?:Caused by:|Suppressed:)\s+(\S.*)$/u;
const omitted = /^\.\.\. \d+ more$/u;

const clean = (line: string) => line.replace(/^\uFEFF/u, '').trim();

export function parseTomcatCatalinaLine(raw: string, lineNumber: number): LogEntry | null {
  const match = header.exec(raw.replace(/^\uFEFF/u, ''));
  if (!match) return null;
  const [, day, month, year, time, level, thread, sourceClass, method, message = ''] = match;
  const monthNumber = months.indexOf(month) + 1;
  if (!monthNumber || !thread.trim()) return null;

  // Validate as a calendar without interpreting it in the browser's timezone.
  const timestamp = year + '-' + String(monthNumber).padStart(2, '0') + '-' + day + 'T' + time;
  const wall = new Date(timestamp + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, -1) !== timestamp) return null;
  return {
    format: TOMCAT_CATALINA_FORMAT, lineNumber, timestamp, level, message, raw,
    metadata: { logger: sourceClass, method, thread },
  };
}

function exceptionClass(text: string): string | undefined {
  return (exceptionHead.exec(text) ?? exceptionHead.exec(nested.exec(text)?.[1] ?? ''))?.[1];
}

function recognizableTrace(text: string, started: boolean): boolean {
  return Boolean(exceptionClass(text)) || frame.test(text) || (started && omitted.test(text));
}

/** The sample engine strips leading spaces: retain an explicit Tomcat source as positive evidence. */
export function countTomcatCatalinaSampleMatches(lines: readonly string[]): number {
  let matches = 0;
  let attached = false;
  let started = false;
  let hasTomcat = false;
  for (const raw of lines) {
    const text = clean(raw);
    const entry = parseTomcatCatalinaLine(text, 1);
    if (entry) {
      hasTomcat ||= containerSource.test(String(entry.metadata.logger));
      matches++;
      attached = true;
      started = false;
    } else if (attached && recognizableTrace(text, started)) {
      matches++;
      started = true;
    } else {
      attached = false;
      started = false;
    }
  }
  return hasTomcat ? matches : 0;
}

export function createTomcatCatalinaRecordReader(options: JavaTraceReaderOptions) {
  return createJavaTraceRecordReader(options, {
    clean,
    parseLine: parseTomcatCatalinaLine,
    isTrace: (raw, text, started) => /^[ \t]/u.test(raw) && recognizableTrace(text, started),
    exceptionClass,
    closeOnBlank: true,
  });
}

export function parseTomcatCatalinaText(content: string): LogParseResult {
  const entries: LogEntry[] = [];
  const issues: LogParseResult['issues'] = [];
  let totalNonEmptyLines = 0;
  const reader = createTomcatCatalinaRecordReader({
    onRecord({ entry }) { entries.push(entry); },
    onIssue(issue) { issues.push(issue); },
  });
  for (const [index, raw] of content.split(/\r\n|\n|\r/u).entries()) {
    if (reader.push(raw, index + 1)) totalNonEmptyLines++;
  }
  reader.finish();
  return { format: TOMCAT_CATALINA_FORMAT, entries, issues, totalNonEmptyLines };
}

export const tomcatCatalinaParser: LogParser = {
  format: TOMCAT_CATALINA_FORMAT,
  parseLine: parseTomcatCatalinaLine,
  parseText: parseTomcatCatalinaText,
};
