import { parseNginxErrorLine } from '../parsers/nginxError.parser';
import type { LogEntry } from '../parsers/types';
import { scanLines, type Anchor } from './scanLines';
import type { TableTimeRange } from './tableTimeRange';

export const PAGE_SIZE = 25;
export type Query = { text: string; levels: readonly string[]; range?: TableTimeRange | null };

export function hasTableFilters({ text, levels, range }: Query) {
  return Boolean(text.trim() || levels.length || range);
}

export function tableQueryKey({ text, levels, range }: Query) {
  return JSON.stringify([text, levels, range?.from, range?.through, range?.kind]);
}

export type Index = { total: number; pages: Anchor[] };

export function recordMatch(index: Index, line: number, byte: number) {
  if (index.total % PAGE_SIZE === 0) index.pages.push({ line, byte });
  index.total++;
}

function matchQuery(query: Query) {
  const needle = query.text.trim().toLocaleLowerCase('es');
  const levels = new Set(query.levels);
  // Nginx writes no offset; lexical order matches the clock fields in the file.
  const peak = query.range?.kind === 'error-peak';
  const from = query.range && (peak ? query.range.from : `${query.range.from}:00`);
  const through = query.range && (peak ? query.range.through : `${query.range.through}:59`);
  return (entry: LogEntry) =>
    (!peak || entry.level === 'error') &&
    (!levels.size || levels.has(entry.level)) &&
    (!from ||
      !through ||
      (entry.timestamp !== null && entry.timestamp >= from && entry.timestamp <= through)) &&
    (!needle ||
      [entry.message, entry.raw, entry.timestamp]
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(needle));
}

export async function indexQuery(file: Blob, query: Query, signal?: AbortSignal): Promise<Index> {
  const index: Index = { total: 0, pages: [] };
  const matches = matchQuery(query);
  await scanLines(
    file,
    (raw, line, byte) => {
      const entry = parseNginxErrorLine(raw, line);
      if (entry && matches(entry)) recordMatch(index, line, byte);
    },
    { signal },
  );
  return index;
}

export async function readPage(
  file: Blob,
  query: Query,
  index: Index,
  page: number,
  signal?: AbortSignal,
) {
  const rows: LogEntry[] = [];
  const start = index.pages[page];
  if (!start) return rows;
  const matches = matchQuery(query);
  const count = Math.min(PAGE_SIZE, index.total - page * PAGE_SIZE);
  await scanLines(
    file,
    (raw, line) => {
      const entry = parseNginxErrorLine(raw, line);
      if (entry && matches(entry)) rows.push(entry);
      return rows.length < count;
    },
    { start, end: index.pages[page + 1]?.byte, signal },
  );
  return rows;
}
