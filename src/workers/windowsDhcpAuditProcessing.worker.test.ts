import { afterEach, describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { prepareReportCsv } from '../core/logs/report/reportCsv';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import { reportPreset } from '../core/logs/report/reportOptions';
import type { WorkerRequest,WorkerResponse } from './logProcessing.types';
import type { EditorRequest,EditorResponse } from '../core/editor/types';
const header='ID,Date,Time,Description,IP Address,Host Name,MAC Address,User Name, TransactionID, QResult,Probationtime, CorrelationID,Dhcid,VendorClass(Hex),VendorClass(ASCII),UserClass(Hex),UserClass(ASCII),RelayAgentInformation,DnsRegError.';
const row=['11','11/15/21','00:00:09','Renew','192.0.2.1','sensitive-host.example','021122334455','private-user','091234109','0','','','','0x1234','"MSFT, 5.0"','','','','0'].join(',');
const file=new File(['\uFEFFMicrosoft DHCP Service Activity Log\r\nEvent ID  Meaning\r\n11\tLease renewal\r\n50+\tOther codes\r\nQResult: 0: NoQuarantine\r\n'+header+'\r\n'+row+'\r\n'+row.replace('192.0.2.1','192.0.2.2')+'\r\nmalformed'],'DhcpSrvLog-Mon.log');
const format='windows-dhcp-audit';
afterEach(()=>vi.unstubAllGlobals());
describe('Windows DHCP streaming and editor',()=>{
 it('ignores the native event legend and reads all events under very small chunks',async()=>{
   const lines:number[]=[];
   const result=await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1},line=>lines.push(line));
   expect(result).toMatchObject({format,parsedLines:2,invalidLines:1,totalNonEmptyLines:3,windowsDhcpAudit:{records:2,withIp:2,withHost:2,withMac:2}});
   expect(lines).toEqual([7,8]);
   expect(await scanMatches(file,{problem:null,text:'',filters:{dhcpRecord:'invalid'}},getEditorAdapter(format),undefined,7)).toEqual([9]);
   expect(result.entries[0]?.metadata).toMatchObject({vendorClassAscii:'MSFT, 5.0',dnsRegError:'0',transactionId:'091234109'});
   expect(result.temporal).toBeUndefined();
   expect(await scanMatches(file,{problem:null,text:'',filters:{ipAddress:'192.0.2.2'}},getEditorAdapter(format),undefined,7)).toEqual([8]);
   expect(await scanMatches(file,{problem:null,text:'private-user',filters:{eventId:'11'}},getEditorAdapter(format),undefined,7)).toEqual([7,8]);
 });
 it('does not expose DHCP identities in any report or CSV mode',async()=>{
   const result=await processLogFile(file);
   const report=await collectReportData(file,result);
   expect(report.context).toEqual([]);
   expect(report.analysis).toMatchObject({errorCount:0,mainError:null,first:null,last:null});
   const outputs=[...(['executive','technical','incident'] as const).map(p=>generateMarkdownReport(report,reportPreset(p))),prepareReportCsv(report,'details',false).text,prepareReportCsv(report,'details',true).text];
   for(const output of outputs) {
     expect(output).toContain('DHCP');
     for(const secret of ['192.0.2.1','sensitive-host','021122334455','private-user','091234109'])expect(output).not.toContain(secret);
   }
 });
 it('returns actual processing worker result',async()=>{
   vi.resetModules();
   const response=await new Promise<WorkerResponse>((resolve,reject)=>{
     const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
     vi.stubGlobal('self',scope);
     void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file,options:{}}}),reject);
   });
   expect(response).toMatchObject({type:'completed',result:{windowsDhcpAudit:{records:2}}});
 });
 it('returns original physical row and structured fields from editor worker',async()=>{
   vi.resetModules();
   const responses:EditorResponse[]=[];
   const scope={onmessage:null as ((request:{data:EditorRequest})=>Promise<void>)|null,postMessage(message:EditorResponse){responses.push(message);}};
   vi.stubGlobal('self',scope);
   await import('./logEditor.worker');
   await scope.onmessage!({data:{type:'open',file,formatId:format,problem:null}});
   await scope.onmessage!({data:{type:'page',id:1,offset:0,focusLine:8,query:{mode:'all',text:'',filters:{ipAddress:'192.0.2.2'}}}});
   const page=responses.find(r=>r.type==='page');
   expect(page).toMatchObject({page:{totalItems:1}});
   expect(page?.page.blocks).toContainEqual(expect.objectContaining({kind:'line',row:expect.objectContaining({number:8,inspection:expect.objectContaining({fields:expect.arrayContaining([expect.objectContaining({id:'ipAddress',value:'192.0.2.2'})])})})}));
 });
 it('keeps bounded rankings and preview but exact editor matching over all rows',async()=>{
   const rows=Array.from({length:550},(_,i)=>row.replace('sensitive-host.example','test'+i+'.example'));
   const large=new File([header+'\n'+rows.join('\n')],'DhcpSrvLog-Tue.log');
   const result=await processLogFile(large);
   expect(result.entries).toHaveLength(25);
   expect(result.windowsDhcpAudit?.hosts.omitted).toBe(50);
   expect(await scanMatches(large,{problem:null,text:'',filters:{hostName:'test549.example'}},getEditorAdapter(format))).toEqual([551]);
 });
});
