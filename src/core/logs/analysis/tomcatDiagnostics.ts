import type { LogEntry } from '../parsers/types';

type ThreadCount = { name: string; severe: number; warning: number };
type Incident = { line: number; endLine: number; level: string; time: string; thread: string; source: string; message: string; exception: string };

export class TomcatDiagnostics {
  private readonly threads = new Map<string, ThreadCount>();
  private readonly incidents: Incident[] = [];
  private omittedThreads = 0;

  add(entry: LogEntry) {
    if (entry.level !== 'SEVERE' && entry.level !== 'WARNING') return;
    const { thread, logger, method, exceptionClass, endLineNumber } = entry.metadata;
    if (typeof thread === 'string') {
      let bucket = this.threads.get(thread);
      if (!bucket && this.threads.size < 256 && thread.length <= 256) {
        bucket = {name: thread, severe: 0, warning: 0};
        this.threads.set(thread, bucket);
      }
      if (bucket) {
        if (entry.level === 'SEVERE') bucket.severe++;
        else bucket.warning++;
      } else this.omittedThreads++;
    }
    this.incidents.push({
      line: entry.lineNumber, endLine: typeof endLineNumber === 'number' ? endLineNumber : entry.lineNumber,
      level: entry.level, time: entry.timestamp ?? '', thread: String(thread ?? '').slice(0, 256),
      source: (String(logger ?? '') + '.' + String(method ?? '')).slice(0, 256),
      message: entry.message.slice(0, 240), exception: String(exceptionClass ?? '').slice(0, 256),
    });
    if (this.incidents.length > 8) this.incidents.shift();
  }

  result() {
    return {
      threads: [...this.threads.values()].sort((a,b) => b.severe-a.severe || b.warning-a.warning || a.name.localeCompare(b.name)).slice(0,10),
      omittedThreads: this.omittedThreads, latest: this.incidents.slice().reverse(),
    };
  }
}

export type TomcatDiagnosticsSummary = ReturnType<TomcatDiagnostics['result']>;