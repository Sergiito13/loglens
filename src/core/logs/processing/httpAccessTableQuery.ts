import { httpStatusFamily, type HttpStatusFamily } from '../analysis/httpAccessSummary';
import { httpAccessParser } from '../parsers/httpAccess.parser';
import type { LogEntry } from '../parsers/types';
import { buildTableIndex, readTablePage, type Index } from './tableIndex';

export interface HttpAccessQuery {
  text: string;
  method?: string;
  status?: number | HttpStatusFamily;
}

export const hasHttpAccessFilters = (query: HttpAccessQuery) => Boolean(query.text.trim() || query.method || query.status !== undefined);
export const httpAccessQueryKey = (query: HttpAccessQuery) => JSON.stringify([query.text.trim().toLowerCase(), query.method, query.status]);

function predicate(query: HttpAccessQuery) {
  const text = query.text.trim().toLowerCase();
  return (entry: LogEntry) => {
    const { status, method } = entry.metadata;
    return (
      (!query.method || query.method === method) &&
      (query.status === undefined || (typeof status === 'number' &&
        (typeof query.status === 'number' ? query.status === status : query.status === httpStatusFamily(status)))) &&
      (!text || entry.raw.toLowerCase().includes(text) || !!entry.timestamp?.toLowerCase().includes(text))
    );
  };
}

export function indexHttpAccessQuery(file: Blob, query: HttpAccessQuery, signal?: AbortSignal): Promise<Index> {
  return buildTableIndex(file, httpAccessParser, predicate(query), signal);
}

export function readHttpAccessPage(file: Blob, query: HttpAccessQuery, index: Index, page: number, signal?: AbortSignal) {
  return readTablePage(file, httpAccessParser, predicate(query), index, page, signal);
}
