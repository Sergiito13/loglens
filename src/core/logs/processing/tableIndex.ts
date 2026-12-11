import type { LogEntry, LogParser } from '../parsers/types';
import { scanLines, type Anchor } from './scanLines';

export const PAGE_SIZE = 25;
export type Index = { total: number; pages: Anchor[] };
type Predicate = (entry: LogEntry) => boolean;

export function recordMatch(index: Index, line: number, byte: number) {
  if (index.total % PAGE_SIZE === 0) index.pages.push({ line, byte });
  index.total++;
}

/** Retain one byte/line checkpoint per page, never the entire matching payload. */
export async function buildTableIndex(file: Blob, parser: LogParser, matches: Predicate, signal?: AbortSignal): Promise<Index> {
  const index: Index = { total: 0, pages: [] };
  await scanLines(file, (raw, line, byte) => {
    const entry = parser.parseLine(raw, line);
    if (entry && matches(entry)) recordMatch(index, line, byte);
  }, { signal });
  return index;
}

export async function readTablePage(
  file: Blob, parser: LogParser, matches: Predicate, index: Index, page: number, signal?: AbortSignal,
): Promise<LogEntry[]> {
  const start = Number.isSafeInteger(page) && page >= 0 ? index.pages[page] : undefined;
  if (!start) return [];
  const count = Math.min(PAGE_SIZE, index.total - page * PAGE_SIZE);
  const rows: LogEntry[] = [];
  await scanLines(file, (raw, line) => {
    const entry = parser.parseLine(raw, line);
    if (entry && matches(entry)) rows.push(entry);
    return rows.length < count;
  }, { start, end: index.pages[page + 1]?.byte, signal });
  return rows;
}
