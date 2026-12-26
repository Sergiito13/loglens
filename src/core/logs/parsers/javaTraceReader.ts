import type { LogEntry, LogParseIssue } from './types';

type JavaRecord = { entry: LogEntry; byte: number; nonEmptyLines: number };

export interface JavaTraceReaderOptions {
  onRecord(record: JavaRecord): void;
  onIssue(issue: LogParseIssue): void;
  onTraceLine?(text: string, entry: LogEntry): void;
  maxTraceChars?: number;
}

interface JavaTraceSyntax {
  clean(raw: string): string;
  parseLine(raw: string, lineNumber: number): LogEntry | null;
  isTrace(raw: string, text: string, started: boolean): boolean;
  exceptionClass(text: string): string | undefined;
  closeOnBlank?: boolean;
}

/** One pending Java event; preview limits do not alter counts or physical line ranges. */
export function createJavaTraceRecordReader({
  onRecord, onIssue, onTraceLine, maxTraceChars = Infinity,
}: JavaTraceReaderOptions, syntax: JavaTraceSyntax) {
  let pending: JavaRecord | undefined;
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

  function push(raw: string, lineNumber: number, byte = 0): boolean {
    const text = syntax.clean(raw);
    if (!text) {
      if (syntax.closeOnBlank) finish();
      return false;
    }
    const entry = syntax.parseLine(raw, lineNumber);
    if (entry) {
      finish();
      pending = { entry, byte, nonEmptyLines: 1 };
      endLine = lineNumber;
    } else if (pending && syntax.isTrace(raw, text, pending.nonEmptyLines > 1)) {
      onTraceLine?.(text, pending.entry);
      const exceptionClass = syntax.exceptionClass(text);
      if (exceptionClass) pending.entry.metadata.exceptionClass ??= exceptionClass;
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
