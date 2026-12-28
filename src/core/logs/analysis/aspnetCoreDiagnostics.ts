import type { LogEntry } from '../parsers/types';

type Group = { name: string; count: number; errors: number; warnings: number; firstLine: number };
type Pair = { category: string; eventId: number; count: number; firstLine: number };
const MAX_TRACKED = 512, MAX_VISIBLE = 10;
const error = (entry: LogEntry) => entry.level === 'Error' || entry.level === 'Critical';

export function acceptsAspnetWindow(value: string) {
  if (!/^-?\d{1,15}:-?\d{1,15}$/u.test(value)) return false;
  const [start,end] = value.split(':').map(Number);
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start < end;
}
export function matchesAspnetWindow(entry: LogEntry, value: string) {
  if (!entry.timestamp?.endsWith('Z') || !acceptsAspnetWindow(value)) return false;
  const [start,end] = value.split(':').map(Number);
  const time = Date.parse(entry.timestamp);
  return time >= start && time < end;
}

class RankedGroup {
  private readonly rows = new Map<string,Group>();
  private omitted = 0;
  add(name: string, entry: LogEntry) {
    let row = this.rows.get(name);
    if (!row) {
      if (this.rows.size >= MAX_TRACKED) { this.omitted++; return; }
      row = { name, count: 0, errors: 0, warnings: 0, firstLine: entry.lineNumber };
      this.rows.set(name,row);
    }
    row.count++;
    if (error(entry)) row.errors++;
    if (entry.level === 'Warning') row.warnings++;
  }
  result(incidentsOnly = false) {
    const rows = [...this.rows.values()].filter(row => !incidentsOnly || row.errors + row.warnings > 0)
      .sort((a,b) => b.errors-a.errors || b.warnings-a.warnings || b.count-a.count || a.firstLine-b.firstLine);
    return { rows: rows.slice(0,MAX_VISIBLE), omitted: this.omitted + rows.slice(MAX_VISIBLE).reduce((sum,row) => sum + row.count,0) };
  }
}

export class AspnetCoreDiagnostics {
  private readonly requestIds = new RankedGroup();
  private readonly exceptionTypes = new RankedGroup();
  private readonly pairs = new Map<string,Pair>();
  private omittedPairs = 0;
  private untypedExceptions = 0;
  private withRequest = 0;
  add(entry: LogEntry) {
    const { requestId, exceptionType, exception, category, eventId } = entry.metadata;
    if (typeof requestId === 'string') { this.withRequest++; this.requestIds.add(requestId,entry); }
    if (typeof exceptionType === 'string') this.exceptionTypes.add(exceptionType,entry);
    else if (typeof exception === 'string' && exception.length > 0) this.untypedExceptions++;
    if (error(entry) && typeof category === 'string' && typeof eventId === 'number') {
      if (!category.trim() || category.length > 256 || /[\r\n]/u.test(category)) { this.omittedPairs++; return; }
      const key = JSON.stringify([category,eventId]);
      const row = this.pairs.get(key);
      if (row) row.count++;
      else if (this.pairs.size < MAX_TRACKED) this.pairs.set(key,{ category,eventId,count:1,firstLine:entry.lineNumber });
      else this.omittedPairs++;
    }
  }
  result() {
    const pairs = [...this.pairs.values()].sort((a,b) => b.count-a.count || a.firstLine-b.firstLine);
    return {
      requests: this.requestIds.result(true), exceptionTypes: this.exceptionTypes.result(), pairs: pairs.slice(0,MAX_VISIBLE),
      omittedPairs: this.omittedPairs + pairs.slice(MAX_VISIBLE).reduce((sum,pair) => sum + pair.count,0),
      untypedExceptions: this.untypedExceptions, withRequest: this.withRequest,
    };
  }
}
export type AspnetCoreDiagnosticsSummary = ReturnType<AspnetCoreDiagnostics['result']>;
