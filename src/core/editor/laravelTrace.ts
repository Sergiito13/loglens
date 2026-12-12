import { createLaravelRecordReader, parseLaravelLine } from '../logs/parsers/laravel.parser';
import { scanLines } from '../logs/processing/scanLines';
import { CHECKPOINT_INTERVAL, type LineIndex } from './lineIndex';

export interface LaravelTrace {
  firstLine: number;
  lastLine: number;
  text: string;
  truncated: boolean;
}

export const MAX_TRACE_CHARS = 32 * 1024;

/** Read the selected event from the original file, using the editor's sparse index. */
export async function readLaravelTrace(
  file: Blob, index: LineIndex, line: number, signal?: AbortSignal,
): Promise<LaravelTrace | null> {
  if (!Number.isSafeInteger(line) || line < 1 || line > index.lineCount) return null;
  let result: LaravelTrace | null = null;
  let finished = false;
  const reader = createLaravelRecordReader({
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
    if (number === line && !parseLaravelLine(raw, number)) return false;
    reader.push(raw, number, byte);
    return !finished;
  }, {
    start: { byte: index.checkpoints[checkpoint], line: checkpoint * CHECKPOINT_INTERVAL + 1 },
    signal,
  });
  if (!finished) reader.finish();
  return result;
}
