import type { LogEntry } from '../logs/parsers/types';
import { createMysqlSlowQueryRecordReader } from '../logs/parsers/mysqlSlowQuery.parser';
import { scanLines } from '../logs/processing/scanLines';
import { CHECKPOINT_INTERVAL, type LineIndex } from './lineIndex';

/** Read just the selected record from a sparse byte checkpoint. */
export async function readMysqlSlowQueryRecord(
  file: Blob, index: LineIndex, line: number, signal?: AbortSignal,
): Promise<LogEntry | null> {
  if (!Number.isSafeInteger(line) || line < 1 || line > index.lineCount) return null;
  let result: LogEntry | null = null;
  let finished = false;
  const reader = createMysqlSlowQueryRecordReader({
    maxPreviewChars: 32 * 1024, maxIssueChars: 0, remainingIssues: () => 0,
    onRecord({ entry }) {
      if (entry.lineNumber === line) result = entry;
      finished = true;
    },
    onInvalid() { finished = true; },
    onBanner() { finished = true; },
  });
  const checkpoint = Math.floor((line - 1) / CHECKPOINT_INTERVAL);
  await scanLines(file, (raw, number, byte) => {
    if (number < line) return;
    if (number === line && !raw.trimStart().startsWith('# Time:')) {
      finished = true;
      return false;
    }
    reader.push(raw, number, byte);
    return !finished;
  }, { start: { byte: index.checkpoints[checkpoint], line: checkpoint * CHECKPOINT_INTERVAL + 1 }, signal });
  if (!finished) reader.finish();
  return result;
}
