import type { LogEntry } from '../parsers/types';

type ThreadCount = { name: string; errors: number; warnings: number; firstLine: number };
type Incident = { line: number; endLine: number; level: string; time: string; thread: string; logger: string; exception: string | null; message: string };

export function springIncident(entry: LogEntry) {
  return entry.level === 'ERROR' || entry.level === 'WARN';
}

export function acceptsSpringWindow(value: string) {
  if (!/^(utc|wall):-?\d{1,15}:-?\d{1,15}$/u.test(value)) return false;
  const [, start, end] = value.split(':');
  return Number.isSafeInteger(Number(start)) && Number.isSafeInteger(Number(end)) && Number(start) < Number(end);
}

export function matchesSpringWindow(entry: LogEntry, value: string) {
  if (!entry.timestamp || !acceptsSpringWindow(value)) return false;
  const [clock, start, end] = value.split(':');
  const utc = entry.timestamp.endsWith('Z');
  if ((clock === 'utc') !== utc) return false;
  const time = Date.parse(utc ? entry.timestamp : entry.timestamp + 'Z');
  return time >= Number(start) && time < Number(end);
}

/** Native diagnostic events only, exact thread identities, bounded previews in file order. */
export class SpringBootDiagnostics {
  private readonly threads = new Map<string, ThreadCount>();
  private readonly incidents: Incident[] = [];
  private omittedThreads = 0;
  add(entry: LogEntry) {
    if (!springIncident(entry)) return;
    const { thread, logger, exceptionClass, endLineNumber } = entry.metadata;
    if (typeof thread === 'string') {
      let row = this.threads.get(thread);
      if (!row && this.threads.size < 512 && thread.length <= 256) {
        row = { name: thread, errors: 0, warnings: 0, firstLine: entry.lineNumber };
        this.threads.set(thread, row);
      }
      if (row) {
        if (entry.level === 'ERROR') row.errors++; else row.warnings++;
      } else this.omittedThreads++;
    }
    this.incidents.push({
      line: entry.lineNumber, endLine: typeof endLineNumber === 'number' ? endLineNumber : entry.lineNumber,
      level: entry.level, time: entry.timestamp ?? '', thread: String(thread ?? '').slice(0, 256),
      logger: String(logger ?? '').slice(0, 256), exception: typeof exceptionClass === 'string' ? exceptionClass.slice(0,256) : null,
      message: entry.message.slice(0, 240),
    });
    if (this.incidents.length > 8) this.incidents.shift();
  }
  result() {
    const threads = [...this.threads.values()].sort((a,b) => b.errors-a.errors || b.warnings-a.warnings || a.name.localeCompare(b.name));
    return {
      threads: threads.slice(0,10), omittedThreads: this.omittedThreads + threads.slice(10).reduce((sum, row) => sum + row.errors + row.warnings, 0),
      latest: this.incidents.slice().reverse(),
    };
  }
}
export type SpringBootDiagnosticsSummary = ReturnType<SpringBootDiagnostics['result']>;
