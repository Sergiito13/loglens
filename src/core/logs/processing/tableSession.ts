import type { Query } from './nginxTableQuery';
import type { LogEntry } from '../parsers/types';

export type TableRequest =
  { type: 'query'; id: number; query: Query; page: number } | { type: 'cancelQuery'; id: number };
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
  private receive?: (response: TableResponse) => void;

  private readonly worker: Worker;
  constructor(worker: Worker) {
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<TableResponse>) => {
      if (data.type === 'page' && data.id === this.id) this.receive?.(data);
    };
    const fail = () => {
      this.failed = 'No se pudo leer el archivo.';
      this.receive?.({ type: 'page', id: this.id, error: this.failed });
      worker.terminate();
    };
    worker.onerror = worker.onmessageerror = fail;
  }

  query(query: Query, page: number, receive: (response: TableResponse) => void) {
    const id = ++this.id;
    this.receive = receive;
    if (this.failed)
      queueMicrotask(() => {
        if (this.id === id) this.receive?.({ type: 'page', id, error: this.failed });
      });
    else this.worker.postMessage({ type: 'query', id, query, page } satisfies TableRequest);
    return () => {
      if (id !== this.id) return;
      this.receive = undefined;
      if (!this.failed) this.worker.postMessage({ type: 'cancelQuery', id } satisfies TableRequest);
    };
  }

  close() {
    this.receive = undefined;
    this.worker.terminate();
  }
}
