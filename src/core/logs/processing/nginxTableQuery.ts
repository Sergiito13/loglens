import { nginxErrorParser } from '../parsers/nginxError.parser';
import type { LogEntry } from '../parsers/types';
import { buildTableIndex, readTablePage, type Index } from './tableIndex';
import { isWithinErrorPeak, type TableTimeRange } from './tableTimeRange';

export { PAGE_SIZE, recordMatch, type Index } from './tableIndex';
export type Query = { text: string; levels: readonly string[]; range?: TableTimeRange | null };

export function hasTableFilters({ text, levels, range }: Query) {
  return Boolean(text.trim() || levels.length || range);
}

export function tableQueryKey({ text, levels, range }: Query) {
  return JSON.stringify([text, levels, range?.from, range?.through, range?.kind]);
}

function matchQuery(query: Query) {
  const needle = query.text.trim().toLocaleLowerCase('es');
  const levels = new Set(query.levels);
  // Nginx writes no offset; lexical order matches the clock fields in the file.
  const peak = query.range?.kind === 'error-peak' ? query.range : null;
  const from = !peak && query.range ? `${query.range.from}:00` : null;
  const through = !peak && query.range ? `${query.range.through}:59` : null;
  return (entry: LogEntry) =>
    (!peak || isWithinErrorPeak(entry, peak)) &&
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

export function indexQuery(file: Blob, query: Query, signal?: AbortSignal): Promise<Index> {
  return buildTableIndex(file, nginxErrorParser, matchQuery(query), signal);
}

export function readPage(file: Blob, query: Query, index: Index, page: number, signal?: AbortSignal) {
  return readTablePage(file, nginxErrorParser, matchQuery(query), index, page, signal);
}
