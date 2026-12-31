import { prepareReportCsv, type CsvReportSource, type CsvTableId, type CsvReportResult } from '../core/logs/report/reportCsv';

export type CsvWorkerRequest = { source: CsvReportSource; table: CsvTableId; anonymous: boolean };
export type CsvWorkerResponse = { ok: true; result: CsvReportResult } | { ok: false };
self.onmessage = (event: MessageEvent<CsvWorkerRequest>) => {
  try {
    const { source, table, anonymous } = event.data;
    const result = prepareReportCsv(source, table, anonymous);
    self.postMessage({ ok: true, result } satisfies CsvWorkerResponse);
  } catch {
    // No original values or file name in failure payloads.
    self.postMessage({ ok: false } satisfies CsvWorkerResponse);
  }
};
