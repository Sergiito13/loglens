import { afterEach, expect, it, vi } from 'vitest';
import { ReportAggregator } from '../core/logs/report/reportAnalysis';
import type { CsvWorkerRequest, CsvWorkerResponse } from './reportCsv.worker';

afterEach(() => vi.unstubAllGlobals());

it('returns only selected redacted CSV or a generic failure, not the original values', async () => {
  const messages: CsvWorkerResponse[] = [];
  const scope = { onmessage: null as ((request: {data: CsvWorkerRequest}) => void) | null,
    postMessage: (message: CsvWorkerResponse) => messages.push(message) };
  vi.stubGlobal('self', scope);
  await import('./reportCsv.worker');
  const source = { filename:'private-name.log', analysis:new ReportAggregator().result(), details: [
    {label:'Route',value:'private-name.log /status?token=never-share-me'},
    {label:'IP',value:'192.0.2.1'},
  ] };
  scope.onmessage!({data:{source, table:'details', anonymous:true}});
  expect(messages).toMatchObject([{ok:true,result:{filename:'loglens-informe-details-redactado.csv',rows:2}}]);
  scope.onmessage!({data:{source, table:'peaks', anonymous:true}});
  expect(messages[1]).toEqual({ok:false});
  expect(JSON.stringify(messages)).not.toMatch(/never-share-me|private-name\.log|192\.0\.2\.1/);
});
