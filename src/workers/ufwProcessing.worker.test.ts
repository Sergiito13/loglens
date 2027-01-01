import { afterEach, describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { inspectLogLine } from '../core/editor/inspectLine';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { prepareReportCsv } from '../core/logs/report/reportCsv';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import { reportPreset } from '../core/logs/report/reportOptions';
import type { WorkerRequest,WorkerResponse } from './logProcessing.types';
import type { EditorRequest,EditorResponse } from '../core/editor/types';
const payload='IN=private-iface OUT= MAC=02:aa:bb:cc:dd:ee SRC=192.0.2.10 DST=198.51.100.1 LEN=60 PROTO=TCP SPT=2345 DPT=443 SYN';
const first='2027-01-01T10:00:00+02:00 private-host kernel: [UFW BLOCK] '+payload;
const file=new File([first+'\r\n[UFW AUDIT] '+payload+'\r\n[UFW BLOCK] invalid'],'ufw.log');
afterEach(()=>vi.unstubAllGlobals());
describe('UFW streaming and editor worker',()=>{
 it('retains a bounded preview but counts all records and masks no invented decisions',async()=>{
   const result=await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1});
   expect(result).toMatchObject({format:'ufw',parsedLines:2,invalidLines:1,ufw:{records:2,actions:{block:1,allow:0,audit:1},undated:1}});
   expect(result.entries).toHaveLength(1);
   const report=await collectReportData(file,result);
   expect(report.context).toEqual([]);
   expect(report.analysis).toMatchObject({errorCount:0,mainError:null,first:'2027-01-01T08:00:00.000Z',last:'2027-01-01T08:00:00.000Z'});
   const outputs=[...(['executive','technical','incident'] as const).map(p=>generateMarkdownReport(report,reportPreset(p))),prepareReportCsv(report,'details',false).text,prepareReportCsv(report,'details',true).text];
   for(const output of outputs){expect(output).toContain('UFW');for(const secret of ['192.0.2.10','198.51.100.1','private-host','private-iface','02:aa:bb:cc:dd:ee'])expect(output).not.toContain(secret);}
 });
 it('bounds every ranking and still matches exact omitted addresses',async()=>{
   const records=Array.from({length:550},(_,i)=>'[UFW BLOCK] '+payload.replace('192.0.2.10','2001:db8::'+i.toString(16)).replace('198.51.100.1','2001:db8::ffff'));
   const large=new File([records.join('\n')],'ufw.log');
   const result=await processLogFile(large);
   expect(result.parsedLines).toBe(550);expect(result.entries).toHaveLength(25);
   expect(result.ufw?.source.omitted).toBe(50);
   expect(await scanMatches(large,{problem:null,text:'',filters:{ufwSrc:'2001:db8::225'}},getEditorAdapter('ufw'))).toEqual([550]);
 });
 it('returns the streaming worker result and physical inspector fields',async()=>{
   vi.resetModules();
   const response=await new Promise<WorkerResponse>((resolve,reject)=>{
    const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
    vi.stubGlobal('self',scope);
    void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file,options:{}}}),reject);
   });
   expect(response).toMatchObject({type:'completed',result:{ufw:{records:2}}});
   const responses:EditorResponse[]=[];
   const scope={onmessage:null as ((request:{data:EditorRequest})=>Promise<void>)|null,postMessage(message:EditorResponse){responses.push(message);}};
   vi.stubGlobal('self',scope);
   await import('./logEditor.worker');
   await scope.onmessage!({data:{type:'open',file,formatId:'ufw',problem:null}});
   await scope.onmessage!({data:{type:'page',id:1,offset:0,focusLine:2,query:{mode:'all',text:'',filters:{ufwAction:'audit'}}}});
   const page=responses.find(r=>r.type==='page');
   expect(page).toMatchObject({page:{totalItems:1}});
   const block=page?.page.blocks.find(b=>b.kind==='line'&&b.row.number===2);
   expect(block?.kind).toBe('line');
   expect(block?.kind==='line' && inspectLogLine(block.row,getEditorAdapter('ufw'))?.fields).toContainEqual(expect.objectContaining({id:'destinationPort',value:443}));
 });
});
