import {afterEach,expect,it,vi} from 'vitest';
import {processLogFile} from '../core/logs/processing/processLogFile';
import {buildWindowsFirewallLayoutIndex} from '../core/editor/windowsFirewallLayoutIndex';
import {parseWindowsFirewallRow} from '../core/logs/parsers/windowsFirewall.parser';
import {collectReportData} from '../core/logs/report/collectReportData';
import {prepareExport} from '../core/export/anonymize';
import {reportPreset} from '../core/logs/report/reportOptions';
import {prepareReportCsv} from '../core/logs/report/reportCsv';
import type {WorkerRequest,WorkerResponse} from './logProcessing.types';
const columns='date time action protocol src-ip dst-ip src-port dst-port size path'.split(' ');
const row='2026-12-31 16:00:00 DROP TCP 192.0.2.1 198.51.100.1 1234 443 42 RECEIVE'.split(' ');
const reverse=row.slice().reverse().join(' ');
const text=['#Software: Microsoft Windows Firewall','#Time Format: Local','#Fields: '+columns.join(' '),row.join(' '),'#Fields: '+columns.slice().reverse().join(' '),reverse,'#Fields: date time invalid',reverse].join('\r\n');
afterEach(()=>vi.unstubAllGlobals());
it('indexes dynamic headers, invalidation and exact physical lines',async()=>{
 const file=new File([text],'private-client.log'),layout=await buildWindowsFirewallLayoutIndex(file,5);
 expect(parseWindowsFirewallRow(reverse,6,layout(6)!)?.metadata.destinationPort).toBe(443);
 expect(layout(8)?.fields).toBeNull();
});
it('runs the actual processing worker entry point',async()=>{
 vi.resetModules();
 const response=await new Promise<WorkerResponse>((resolve,reject)=>{
  const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
  vi.stubGlobal('self',scope);void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([text],'fixture.log'),options:{chunkSizeBytes:8}}}),reject);
 });
 expect(response).toMatchObject({type:'completed',result:{format:'windows-firewall',parsedLines:2,invalidLines:2,windowsFirewall:{records:2,actions:{drop:2}}}});
});
it('all anonymous report presets and CSV contain aggregates but never raw endpoints or names',async()=>{
 const file=new File([text],'private-client.log'),result=await processLogFile(file),data=await collectReportData(file,result);
 expect(data.analysis.errorCount).toBe(0);expect(data.context).toEqual([]);expect(data.analysis.hasZonelessDates).toBe(true);
 for(const preset of ['technical','executive','incident'] as const){const output=await prepareExport({kind:'report',data,options:reportPreset(preset)});for(const privateValue of ['192.0.2.1','198.51.100.1','private-client.log'])expect(output.text).not.toContain(privateValue);expect(output.text).toContain('Registros Windows Firewall');}
 const csv=prepareReportCsv(data,'details',true);expect(csv.text).toContain('Registros Windows Firewall');expect(csv.text).not.toContain('192.0.2.1');
});
