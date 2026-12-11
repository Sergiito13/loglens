import type { HttpAccessQuery } from './httpAccessTableQuery';
import type { PeakComparison, PeakWindow } from './nginxPeakComparison';
import type { Query } from './nginxTableQuery';
import type { LogEntry } from '../parsers/types';

export type TableRequest =
  | { type: 'query'; id: number; query: Query; page: number }
  | { type: 'queryAccess'; id: number; query: HttpAccessQuery; page: number }
  | { type: 'cancelQuery'; id: number };
export type CompareRequest =
  | { type: 'comparePeak'; id: number; window: PeakWindow }
  | { type: 'cancelComparison'; id: number };
export type CompareResponse = {
  type: 'comparison';
  id: number;
  result?: PeakComparison;
  error?: string;
};

export type TableResponse = {
  type: 'page';
  id: number;
  rows?: LogEntry[];
  total?: number;
  error?: string;
};

/** Takes ownership of the analysis worker after it reports completion. */
export class TableSession {
  private id = 0;
  private failed?: string;
  private comparison?: (response: CompareResponse) => void;
  private comparisonId = 0;
  private receive?: (response: TableResponse) => void;

  private readonly worker: Worker;
  constructor(worker: Worker) {
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<TableResponse | CompareResponse>) => {
      if (data.type === 'page' && data.id === this.id) this.receive?.(data);
      if (data.type === 'comparison' && data.id === this.comparisonId) this.comparison?.(data);
    };
    const fail = () => {
      this.failed = 'No se pudo leer el archivo.';
      this.receive?.({ type: 'page', id: this.id, error: this.failed });
      this.comparison?.({ type: 'comparison', id: this.comparisonId, error: this.failed });
      worker.terminate();
    };
    worker.onerror = worker.onmessageerror = fail;
  }

  query(query: Query, page: number, receive: (response: TableResponse) => void) {
    return this.requestPage({ type: 'query', query, page }, receive);
  }

  queryAccess(query: HttpAccessQuery, page: number, receive: (response: TableResponse) => void) {
    return this.requestPage({ type: 'queryAccess', query, page }, receive);
  }

  private requestPage(
    request: { type: 'query'; query: Query; page: number } | { type: 'queryAccess'; query: HttpAccessQuery; page: number },
    receive: (response: TableResponse) => void,
  ) {
    const id = ++this.id;
    this.receive = receive;
    if (this.failed)
      queueMicrotask(() => {
        if (this.id === id) this.receive?.({ type: 'page', id, error: this.failed });
      });
    else this.worker.postMessage({ ...request, id } satisfies TableRequest);
    return () => {
      if (id !== this.id) return;
      this.receive = undefined;
      if (!this.failed) this.worker.postMessage({ type: 'cancelQuery', id } satisfies TableRequest);
    };
  }

  compare(window: PeakWindow, receive: (response: CompareResponse) => void) {
    const id = ++this.comparisonId;
    this.comparison = receive;
    if (this.failed)
      queueMicrotask(() => {
        if (this.comparisonId === id)
          this.comparison?.({ type: 'comparison', id, error: this.failed });
      });
    else this.worker.postMessage({ type: 'comparePeak', id, window } satisfies CompareRequest);
    return () => {
      if (id !== this.comparisonId) return;
      this.comparison = undefined;
      if (!this.failed) this.worker.postMessage({ type: 'cancelComparison', id } satisfies CompareRequest);
    };
  }

  close() {
    this.comparison = undefined;
    this.receive = undefined;
    this.worker.terminate();
  }
}
