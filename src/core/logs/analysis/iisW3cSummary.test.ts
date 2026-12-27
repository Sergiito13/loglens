import { describe, expect, it } from 'vitest';
import { IisW3cAggregator } from './iisW3cSummary';
import { iisFields, iisHeader, iisReordered } from '../parsers/fixtures/iisW3cFixture';
import { processLogFile } from '../processing/processLogFile';
import { scanMatches } from '../../editor/relatedIndex';
import { iisW3cEditorAdapter } from '../../editor/adapters/iisW3c.adapter';
import type { LogEntry } from '../parsers/types';

describe('IIS scale and missing fields', () => {
  it('aggregates an entire 50,000-request file with a bounded preview and finds its last diagnostic row', async () => {
    const rows = Array.from({ length: 49_999 }, (_, i) =>
      `2026-12-19 23:59:${String(i % 60).padStart(2, '0')} GET /route-${i % 5} - 200 0 0 8`);
    const file = new File([[iisHeader, iisFields, ...rows, iisReordered,
      '503 00:01:00 /diagnostics 2026-12-20 GET 2 940 0'].join('\r\n')], 'u_ex261220.log');
    const result = await processLogFile(file, { maxStoredEntries: 4, chunkSizeBytes: 16_384 });
    expect(result.parsedLines).toBe(50_000);
    expect(result.entries).toHaveLength(4);
    expect(result.iisW3c).toMatchObject({
      requests: 50_000, p95Ms: 10, latencySamples: 50_000,
      errorCodes: [{ status: 503, substatus: 2, count: 1 }],
    });
    expect(result.iisW3c?.slowRoutes[0]).toMatchObject({ line: 50_003, path: '/diagnostics', p95Ms: 940 });
    expect(await scanMatches(file, { problem: null, text: '', filters: { iisCode: '503.2' } }, iisW3cEditorAdapter)).toEqual([50_003]);
  });

  it('bounds high-cardinality summaries without dropping global totals or conflating zero and missing', () => {
    const aggregator = new IisW3cAggregator();
    const base: LogEntry = { lineNumber: 1, format: 'iis-w3c', timestamp: null, level: 'access', message: '', raw: '', metadata: {} };
    aggregator.add({ ...base, metadata: { status: 404, substatus: 0 } });
    aggregator.add({ ...base, metadata: { status: 404 } });
    for (let index = 0; index < 300; index++) aggregator.add({
      ...base, metadata: { status: 503, substatus: index, method: 'GET', path: '/route-' + index, durationMs: 0 },
    });
    expect(aggregator.result()).toMatchObject({
      requests: 302, statusFamilies: { '4xx': 2, '5xx': 300 },
      latencySamples: 300, p95Ms: 0, omittedRoutes: 44, omittedCodes: 46,
    });
    expect(aggregator.result().errorCodes.slice(0, 2)).toEqual([
      { status: 404, substatus: 0, count: 1 }, { status: 404, substatus: null, count: 1 },
    ]);
  });
});

it('separates native Win32 codes and filters exact paths and UTC errors across field changes',async()=>{
 const rows=[iisHeader,iisFields,'2026-12-19 23:59:00 GET /item - 404 3 64 8','2026-12-19 23:59:01 GET /item - 200 0 64 16','2026-12-19 23:59:02 GET /items - 503 2 0 120','2026-12-19 23:59:03 GET /item - 200 0 - 20'];
 const file=new File([rows.join('\n')],'u_ex261220.log');
 const result=await processLogFile(file);
 expect(result.iisW3c).toMatchObject({requests:4,win32Codes:[{code:64,count:2}],missingWin32:1});
 expect(await scanMatches(file,{problem:null,text:'',filters:{iisWin32:'64'}},iisW3cEditorAdapter)).toEqual([3,4]);
 expect(await scanMatches(file,{problem:null,text:'',filters:{iisRoute:JSON.stringify(['GET','/item'])}},iisW3cEditorAdapter)).toEqual([3,4,6]);
 const t=Date.parse('2026-12-19T23:59:00Z');
 expect(await scanMatches(file,{problem:null,text:'',filters:{iisWindow:t+':'+(t+2000)}},iisW3cEditorAdapter)).toEqual([3]);
 expect(new IisW3cAggregator().result()).toMatchObject({requests:0,win32Codes:[],trend:null});
});