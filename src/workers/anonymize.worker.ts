import { prepareExport, type ExportResult, type ExportSource } from '../core/export/anonymize';

export type AnonymizeResponse = { ok: true; result: ExportResult } | { ok: false };
self.onmessage = async (event: MessageEvent<ExportSource>) => {
  try {
    const result = await prepareExport(event.data);
    self.postMessage({ ok: true, result } satisfies AnonymizeResponse);
  } catch {
    // No original values, file names or parser diagnostics in errors.
    self.postMessage({ ok: false } satisfies AnonymizeResponse);
  }
};
