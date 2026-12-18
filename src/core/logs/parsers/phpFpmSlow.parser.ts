import { parsePhpFpmSlowFrame, parsePhpFpmSlowHeader, parsePhpFpmSlowScript, PHP_FPM_DUMP_FAILURE, PHP_FPM_SLOW_FORMAT, type PhpFpmSlowHeader } from './phpFpmSlowSyntax';
import type { LogEntry, LogParseIssue, LogParser } from './types';

interface ReaderOptions {
  maxPreviewChars: number;
  onRecord(record: { entry: LogEntry; byte: number; nonEmptyLines: number; rawMatched: boolean }): void;
  matchesRawLine?(line: string): boolean;
  onIssue?(issue: LogParseIssue): void;
}
interface Block {
  header: PhpFpmSlowHeader;
  rawHeader: string;
  raw: string;
  start: number;
  end: number;
  byte: number;
  lines: number;
  script: string | null;
  rawScript: string;
  frames: number;
  topFunction: string | null;
  topFile: string | null;
  topLine: number | null;
  failed: boolean;
  clipped: boolean;
  rawMatched: boolean;
}

export function createPhpFpmSlowRecordReader({ maxPreviewChars, onRecord, onIssue, matchesRawLine }: ReaderOptions) {
  let block: Block | undefined;
  function issue(raw: string, lineNumber: number) {
    onIssue?.({ raw, lineNumber, reason: 'Línea fuera de un bloque PHP-FPM Slow Log válido' });
  }
  function finish() {
    const b = block;
    block = undefined;
    if (!b) return;
    if (!b.script || (!b.frames && !b.failed)) {
      issue(b.rawHeader, b.start);
      if (b.script) issue(b.rawScript, b.start + 1);
      return;
    }
    const localIso = new Date(b.header.wallTimeMs).toISOString().slice(0, 19);
    const micros = b.header.localTime.slice(20);
    const preview = (value: string | null) => value === null ? null : value.slice(0, 8192);
    const entry: LogEntry = {
      format: PHP_FPM_SLOW_FORMAT,
      lineNumber: b.start,
      timestamp: localIso + micros,
      level: 'slow',
      message: preview(b.script) ?? '',
      raw: b.raw,
      metadata: {
        pool: b.header.pool, pid: b.header.pid, script: preview(b.script),
        topFunction: preview(b.topFunction), topFile: preview(b.topFile), topLine: b.topLine,
        endLineNumber: b.end, frames: b.frames, dumpFailed: b.failed,
        previewTruncated: b.clipped, wallTimeMs: b.header.wallTimeMs,
      },
    };
    onRecord({ entry, byte: b.byte, nonEmptyLines: b.lines, rawMatched: b.rawMatched });
  }
  function add(raw: string, line: number) {
    if (!block) return;
    const available = Math.max(0, maxPreviewChars - block.raw.length);
    if (available > 0) block.raw += '\n'.concat(raw.slice(0, available - 1));
    block.clipped ||= raw.length + 1 > available;
    block.rawMatched ||= matchesRawLine?.(raw) ?? false;
    block.end = line;
    block.lines++;
  }
  return {
    push(raw: string, line: number, byte: number) {
      const header = parsePhpFpmSlowHeader(raw);
      if (header) {
        finish();
        block = {
          header, rawHeader: raw, raw: raw.slice(0, maxPreviewChars), start: line, end: line, byte,
          lines: 1, script: null, rawScript: '', frames: 0, topFunction: null, topFile: null,
          topLine: null, failed: false, clipped: raw.length > maxPreviewChars,
          rawMatched: matchesRawLine?.(raw) ?? false,
        };
        return;
      }
      if (!raw.trim()) { finish(); return; }
      if (block && !block.script) {
        const script = parsePhpFpmSlowScript(raw);
        if (script) { block.script = script; block.rawScript = raw; add(raw, line); return; }
      } else if (block) {
        const frame = parsePhpFpmSlowFrame(raw);
        if (frame) {
          if (!block.frames) {
            block.topFunction = frame.functionName;
            block.topFile = frame.file;
            block.topLine = frame.line;
          }
          block.frames++;
          add(raw, line);
          return;
        }
        if (raw === PHP_FPM_DUMP_FAILURE) {
          block.failed = true;
          add(raw, line);
          finish();
          return;
        }
      }
      finish();
      issue(raw, line);
    },
    finish,
  };
}

export const phpFpmSlowParser: LogParser = {
  format: PHP_FPM_SLOW_FORMAT,
  parseLine(raw, lineNumber) {
    const header = parsePhpFpmSlowHeader(raw);
    if (!header) return null;
    return {
      format: PHP_FPM_SLOW_FORMAT, lineNumber, level: 'slow', message: raw, raw,
      timestamp: new Date(header.wallTimeMs).toISOString().slice(0, 19) + header.localTime.slice(20),
      metadata: { pool: header.pool, pid: header.pid },
    };
  },
  parseText(content) {
    const entries: LogEntry[] = [];
    const issues: LogParseIssue[] = [];
    let totalNonEmptyLines = 0;
    const reader = createPhpFpmSlowRecordReader({
      maxPreviewChars: 8192,
      onRecord: ({ entry }) => entries.push(entry),
      onIssue: (issue) => issues.push(issue),
    });
    content.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).forEach((raw, index) => {
      if (raw.trim()) totalNonEmptyLines++;
      reader.push(raw, index + 1, 0);
    });
    reader.finish();
    return { format: PHP_FPM_SLOW_FORMAT, entries, issues, totalNonEmptyLines };
  },
};
