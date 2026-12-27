import { createPhpErrorRecordReader, parsePhpErrorLine, PHP_ERROR_FORMAT } from '../logs/parsers/phpError.parser';
import { createTomcatCatalinaRecordReader, parseTomcatCatalinaLine, TOMCAT_CATALINA_FORMAT } from '../logs/parsers/tomcatCatalina.parser';
import { createPhpFpmSlowRecordReader } from '../logs/parsers/phpFpmSlow.parser';
import { parsePhpFpmSlowHeader, PHP_FPM_SLOW_FORMAT } from '../logs/parsers/phpFpmSlowSyntax';
import { createLaravelRecordReader, parseLaravelLine } from '../logs/parsers/laravel.parser';
import { scanLines } from '../logs/processing/scanLines';
import { CHECKPOINT_INTERVAL, type LineIndex } from './lineIndex';

import { createSpringBootRecordReader, parseSpringBootLine, SPRING_BOOT_FORMAT } from '../logs/parsers/springBoot.parser';

export interface LaravelTrace {
  firstLine: number;
  lastLine: number;
  text: string;
  truncated: boolean;
}

export const MAX_TRACE_CHARS = 32 * 1024;

/** Read the selected event from the original file, using the editor's sparse index. */
export function readLaravelTrace(file: Blob, index: LineIndex, line: number, signal?: AbortSignal): Promise<LaravelTrace | null> {
  return readLogTrace(file, index, line, 'laravel', signal);
}

export async function readLogTrace(
  file: Blob, index: LineIndex, line: number, format: string, signal?: AbortSignal,
): Promise<LaravelTrace | null> {
  if (!Number.isSafeInteger(line) || line < 1 || line > index.lineCount) return null;
  if (format === PHP_FPM_SLOW_FORMAT) return readPhpFpmTrace(file, index, line, signal);
  let result: LaravelTrace | null = null;
  let finished = false;
  const spring = format === SPRING_BOOT_FORMAT;
  const tomcat = format === TOMCAT_CATALINA_FORMAT;
  const php = format === PHP_ERROR_FORMAT;
  if (!spring && !tomcat && !php && format !== 'laravel') return null;
  const readRecord = php ? createPhpErrorRecordReader : tomcat ? createTomcatCatalinaRecordReader : spring ? createSpringBootRecordReader : createLaravelRecordReader;
  const parseHeader = php ? parsePhpErrorLine : tomcat ? parseTomcatCatalinaLine : spring ? parseSpringBootLine : parseLaravelLine;
  const reader = readRecord({
    maxTraceChars: MAX_TRACE_CHARS,
    onIssue: () => { finished = true; },
    onRecord({ entry }) {
      finished = true;
      if (entry.lineNumber !== line || typeof entry.metadata.endLineNumber !== 'number' || entry.metadata.endLineNumber <= line) return;
      result = {
        firstLine: line + 1,
        lastLine: entry.metadata.endLineNumber,
        text: typeof entry.metadata.trace === 'string' ? entry.metadata.trace : '',
        truncated: entry.metadata.traceTruncated === true,
      };
    },
  });
  const checkpoint = Math.floor((line - 1) / CHECKPOINT_INTERVAL);
  await scanLines(file, (raw, number, byte) => {
    if (number < line) return;
    if (number === line && !parseHeader(raw, number)) return false;
    reader.push(raw, number, byte);
    return !finished;
  }, {
    start: { byte: index.checkpoints[checkpoint], line: checkpoint * CHECKPOINT_INTERVAL + 1 },
    signal,
  });
  if (!finished) reader.finish();
  return result;
}

async function readPhpFpmTrace(file: Blob, index: LineIndex, line: number, signal?: AbortSignal): Promise<LaravelTrace | null> {
  let result: LaravelTrace | null = null;
  let finished = false;
  const reader = createPhpFpmSlowRecordReader({
    maxPreviewChars: MAX_TRACE_CHARS,
    onIssue() { finished = true; },
    onRecord({ entry }) {
      finished = true;
      if (entry.lineNumber !== line || typeof entry.metadata.endLineNumber !== 'number') return;
      result = { firstLine: line, lastLine: entry.metadata.endLineNumber, text: entry.raw,
        truncated: entry.metadata.previewTruncated === true };
    },
  });
  const checkpoint = Math.floor((line - 1) / CHECKPOINT_INTERVAL);
  await scanLines(file, (raw, number, byte) => {
    if (number < line) return;
    if (number === line && !parsePhpFpmSlowHeader(raw)) { finished = true; return false; }
    reader.push(raw, number, byte);
    return !finished;
  }, { start: { byte: index.checkpoints[checkpoint], line: checkpoint * CHECKPOINT_INTERVAL + 1 }, signal });
  if (!finished) reader.finish();
  return result;
}
