import {afterEach,expect,it,vi} from 'vitest';
import {processLogFile} from '../core/logs/processing/processLogFile';
import {collectReportData} from '../core/logs/report/collectReportData';
import {prepareExport} from '../core/export/anonymize';
import {reportPreset} from '../core/logs/report/reportOptions';
import {prepareReportCsv} from '../core/logs/report/reportCsv';
import type {WorkerRequest,WorkerResponse} from './logProcessing.types';
const query='01-Jan-2027 12:00:00.123 queries: info: client @0x1234 192.0.2.1#1234 (internal.example): query: internal.example IN AAAA +E(0)T (198.51.100.1)';
const text=[query,query,'malformed secret.domain'].join('\r\n');
afterEach(()=>vi.unstubAllGlobals());
it('runs the actual worker and preserves recognized and malformed counts',async()=>{
 vi.resetModules();
 const response=await new Promise<WorkerResponse>((resolve,reject)=>{
  const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
  vi.stubGlobal('self',scope);void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([text],'fixture.log'),options:{chunkSizeBytes:8}}}),reject);
 });
 expect(response).toMatchObject({type:'completed',result:{format:'bind9-query',parsedLines:2,invalidLines:1,bind9Query:{records:2,tcp:2,recursionDesired:2},temporal:undefined}});
});
it('all anonymous report presets and CSV contain aggregates but never raw DNS names or endpoints',async()=>{
 const file=new File([text],'private-client.log'),result=await processLogFile(file),data=await collectReportData(file,result);
 expect(data.analysis.errorCount).toBe(0);expect(data.context).toEqual([]);expect(data.analysis.hasZonelessDates).toBe(true);
 for(const preset of ['technical','executive','incident'] as const){const output=await prepareExport({kind:'report',data,options:reportPreset(preset)});for(const privateValue of ['192.0.2.1','198.51.100.1','internal.example','private-client.log','secret.domain'])expect(output.text).not.toContain(privateValue);expect(output.text).toContain('Consultas DNS BIND 9');}
 const csv=prepareReportCsv(data,'details',true);expect(csv.text).toContain('Consultas DNS BIND 9');expect(csv.text).not.toContain('internal.example');
});
