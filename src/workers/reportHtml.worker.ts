import { prepareHtmlReport, type HtmlReportResult, type HtmlReportSource } from '../core/logs/report/reportHtml';

export type HtmlWorkerRequest = { source: HtmlReportSource; anonymous: boolean };
export type HtmlWorkerResponse = { ok: true; result: HtmlReportResult } | { ok: false };

self.onmessage = (event: MessageEvent<HtmlWorkerRequest>) => {
  try {
    const result = prepareHtmlReport(event.data.source, event.data.anonymous);
    self.postMessage({ ok: true, result } satisfies HtmlWorkerResponse);
  } catch {
    self.postMessage({ ok: false } satisfies HtmlWorkerResponse);
  }
};
