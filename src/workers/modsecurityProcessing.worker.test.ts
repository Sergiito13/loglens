import { describe, it, expect, vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { reportPreset } from '../core/logs/report/reportOptions';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest,WorkerResponse } from './logProcessing.types';
import { prepareExport } from '../core/export/anonymize';
const tx = {client_ip:'192.0.2.1', time_stamp:'Tue Dec 29 08:15:32 2026',server_id:'server',client_port:12345,host_ip:'198.51.100.2',host_port:443,unique_id:'tx-1',request:{method:'GET',http_version:'1.1',hostname:'example.test',uri:'/sample?private=SECRET',body:'SECRET'},response:{http_code:403,body:'SECRET'},messages:[{message:'SECRET',details:{ruleId:'942100',severity:'2',match:'SECRET',data:'SECRET'}},{message:'SECRET',details:{ruleId:'942100',severity:'4'}}]};
const record = (overrides:object={})=>JSON.stringify({transaction:{...tx,...overrides}});
describe('ModSecurity v3 native audit JSON',()=>{
  it('detects native transaction envelope and rejects v2, arrays and unrelated JSON',()=>{
    expect(detectLogFormat(record()).format).toBe('modsecurity-v3-audit-json');
    expect(detectLogFormat(JSON.stringify({transaction:{time:tx.time_stamp,transaction_id:'x'}})).format).toBe('unknown');
    expect(detectLogFormat('['+record()+']').format).toBe('unknown');
    expect(detectLogFormat('{"transaction":{"unique_id":"x"}}').format).toBe('unknown');
  });
  it('aggregates recorded facts rather than inferred attacks and retains original line positions',async()=>{
    const file = new File([record()+'\n\n'+record({unique_id:'tx-2',is_interrupted:true,response:{http_code:200},messages:[]})+'\ninvalid\n'+record({unique_id:'tx-3',request:undefined,response:undefined,messages:undefined})],'audit.jsonl');
    const result = await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1});
    expect(result).toMatchObject({parsedLines:3,invalidLines:1,modsecurity:{transactions:3,withMessages:1,messages:2,interrupted:1,interruptionUnknown:2}});
    expect(result.entries[0].timestamp).toBe('2026-12-29T08:15:32');
    expect(JSON.stringify(result.entries[0].metadata)).not.toContain('SECRET');
    expect(result.entries[0].raw).not.toContain('SECRET');
    const adapter=getEditorAdapter(result.format);
    expect(await scanMatches(file,{problem:null,text:'',filters:{modsecRule:'942100'}},adapter)).toEqual([1]);
    expect(await scanMatches(file,{problem:null,text:'',filters:{modsecInterrupted:'true'}},adapter)).toEqual([3]);
    const report=await collectReportData(file,result);
    expect(report.analysis).toMatchObject({errorCount:0,hasZonelessDates:true});
    expect(report.context).toEqual([]);
    expect(JSON.stringify(report)).not.toContain('SECRET');
  });
  it('uses explicit rule severity values and exact IDs beyond the bounded ranking',async()=>{
    const messages=Array.from({length:600},(_,i)=>({message:'Synthetic',details:{ruleId:String(1000+i),severity:String(i%8)}}));
    const file=new File([record({messages})],'audit.log');
    const result=await processLogFile(file);
    expect(result.modsecurity?.rules.omitted).toBe(100);
    expect(result.modsecurity?.severities.rows.map(row=>row.name).sort()).toEqual(['0','1','2','3','4','5','6','7']);
    const adapter=getEditorAdapter(result.format);
    expect(await scanMatches(file,{problem:null,text:'',filters:{modsecRule:'1599'}},adapter)).toEqual([1]);
    expect(await scanMatches(file,{problem:null,text:'',filters:{modsecSeverity:'7'}},adapter)).toEqual([1]);
  });
  it('checks original worker entry point and every report preset without raw context',async()=>{
    vi.resetModules();
    const file=new File([record()+'\n'+record({is_interrupted:true})],'audit.json');
    let response:WorkerResponse;
    try {
      response=await new Promise<WorkerResponse>((resolve,reject)=>{
        const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
        vi.stubGlobal('self',scope);
        void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file,options:{}}}),reject);
      });
    } finally {vi.unstubAllGlobals();}
    expect(response).toMatchObject({type:'completed',result:{modsecurity:{transactions:2,interrupted:1}}});
    const result=await processLogFile(file);
    const report=await collectReportData(file,result);
    for(const preset of ['technical','executive','incident'] as const) {
      expect(generateMarkdownReport(report,reportPreset(preset))).toContain('ModSecurity v3');
      expect((await prepareExport({kind:'report',data:report,options:reportPreset(preset)})).text).not.toContain('SECRET');
    }
    const raw=await prepareExport({kind:'file',file,format:result.format});
    expect(raw.text).not.toContain('SECRET');
    expect(raw.lines).toBe(2);
  });
  it('fails closed for raw anonymized native transactions and unparseable rows',async()=>{
    const exported=await prepareExport({kind:'rows',format:'modsecurity-v3-audit-json',rows:[{number:1,text:record()},{number:2,text:'invalid SECRET'}]});
    expect(exported.text).not.toContain('SECRET');
    expect(exported.lines).toBe(2);
  });
});
