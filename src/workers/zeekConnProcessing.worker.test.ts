import { afterEach,describe,expect,it,vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { buildZeekLayoutIndex } from '../core/editor/zeekLayoutIndex';
import { parseZeekConnRow } from '../core/logs/parsers/zeekConn.parser';
import { reportDetails } from '../core/logs/report/reportData';
import type { WorkerRequest,WorkerResponse } from './logProcessing.types';
afterEach(()=>vi.unstubAllGlobals());

const columns=['ts','uid','id.orig_h','id.orig_p','id.resp_h','id.resp_p','proto','conn_state','duration','orig_bytes','resp_bytes'];
const types=['time','string','addr','port','addr','port','enum','string','interval','count','count'];
const lineA=['1760000000.1','CA','192.0.2.1','51234','198.51.100.1','443','tcp','SF','0.2','100','50'];
const lineB=['1760000000.2','CB','192.0.2.2','51235','198.51.100.1','443','tcp','S0','-','-','-'];
const text=['#separator \\x09','#path\tconn',['#fields',...columns].join('\t'),['#types',...types].join('\t'),lineA.join('\t'),lineB.join('\t'),'bad row',
 ['#fields',...columns.slice().reverse()].join('\t'),['#types',...types.slice().reverse()].join('\t'),
 lineA.slice().reverse().join('\t'),'#close\tend'].join('\r\n');

describe('Zeek end-to-end processing',()=>{
 it('streams multi-schema ASCII with exact physical line indexes and bounded previews',async()=>{
   const file=new File(['\uFEFF',text],'conn.log');
   const lines:number[]=[];
   const result=await processLogFile(file,{maxStoredEntries:1,chunkSizeBytes:5},line=>lines.push(line));
   expect(result).toMatchObject({format:'zeek-conn',totalNonEmptyLines:4,parsedLines:3,invalidLines:1,truncatedEntries:true,zeekConn:{connections:3,incomplete:1,payloadRecords:2,durationSamples:2}});
   expect(lines).toEqual([5,6,10]);
   expect(result.issues[0]?.lineNumber).toBe(7);
   expect(result.reportAnalysis?.errorCount).toBe(0);
   expect(reportDetails(result)).toContainEqual({label:'Conexiones Zeek registradas',value:3});
   const adapter=getEditorAdapter('zeek-conn');
   expect(await scanMatches(file,{problem:null,text:'',filters:{zeekRecord:'incomplete'}},adapter,undefined,7)).toEqual([6]);
   expect(await scanMatches(file,{problem:null,text:'',filters:{zeekResponder:'198.51.100.1:443'}},adapter,undefined,7)).toEqual([5,6,10]);
   expect(await scanMatches(file,{problem:null,text:'CA',filters:{zeekRecord:'timed'}},adapter,undefined,7)).toEqual([5,10]);
   const layout=await buildZeekLayoutIndex(file,5);
   expect(parseZeekConnRow(lineA.slice().reverse().join('\t'),10,layout(10)!)?.metadata.respPort).toBe(443);
   expect(layout(11)?.fields).not.toBeNull();
   expect(layout(12)?.fields).toBeNull();
 });
 it.each(['conn.log','conn.jsonl','conn.ndjson','conn.json'])('accepts native JSON lines as %s',async(name)=>{
   const object=Object.fromEntries(columns.map((key,i)=>[key,['ts','id.orig_p','id.resp_p','duration','orig_bytes','resp_bytes'].includes(key)?Number(lineA[i]):lineA[i]]));
   const file=new File([JSON.stringify(object)+'\n'+JSON.stringify({...object,conn_state:'REJ'})+'\nmalformed'],name);
   const result=await processLogFile(file,{chunkSizeBytes:9});
   expect(result).toMatchObject({format:'zeek-conn',parsedLines:2,invalidLines:1,zeekConn:{connections:2,incomplete:1}});
 });
 it('handles header-only and malformed optional data without fake counts',async()=>{
   const file=new File([text.split('\r\n').slice(0,4).join('\n')],'conn.log');
   expect(await processLogFile(file)).toMatchObject({parsedLines:0,invalidLines:0,zeekConn:{connections:0,p95Seconds:null}});
 });
 it('uses the real worker entry point',async()=>{
   vi.resetModules();
   const response=await new Promise<WorkerResponse>((resolve,reject)=>{
     const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
     vi.stubGlobal('self',scope);
     void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([text],'conn.log'),options:{}}}),reject);
   });
   expect(response).toMatchObject({type:'completed',result:{format:'zeek-conn',zeekConn:{connections:3}}});
 });
});
