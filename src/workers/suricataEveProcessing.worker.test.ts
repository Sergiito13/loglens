import { afterEach, describe, expect, it, vi } from 'vitest';
import { eveAlert, eveFlow, eveSample } from '../core/logs/parsers/fixtures/suricataEveFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { caddyRow } from '../core/logs/parsers/fixtures/caddyAccessFixture';
import { traefikRow } from '../core/logs/parsers/fixtures/traefikAccessFixture';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(()=>vi.unstubAllGlobals());
describe('Suricata EVE full streaming pipeline',()=>{
  it.each(['eve.json','eve.jsonl','eve.ndjson','eve.log','eve.txt'])('processes %s and navigates to original physical lines',async name=>{
    const file=new File(['\uFEFF',eveSample.replaceAll('\n','\r\n')],name);
    const valid:number[]=[];
    const result=await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1},line=>valid.push(line));
    expect(result).toMatchObject({format:'suricata-eve-json',parsedLines:4,invalidLines:1,totalNonEmptyLines:5,truncatedEntries:true,
      suricataEve:{events:4,alerts:2,nonAlerts:2,priorityOne:1,ruleBlocked:1,verdictDrops:1}});
    expect(valid).toEqual([1,3,5,6]);
    expect(result.temporal?.totalDated).toBe(4);
    expect(result.temporal?.all.buckets.reduce((sum,b)=>sum+b.counts.critical,0)).toBe(1);
    expect(result.temporal?.all.buckets.reduce((sum,b)=>sum+b.counts.warn,0)).toBe(1);
    const adapter=getEditorAdapter(result.format);
    const query={problem:null,text:'',filters:{}};
    const matching=async(filters:Record<string,string>)=>scanMatches(file,{...query,filters},adapter);
    expect(await matching({eveRecord:'valid'})).toEqual([1,3,5,6]);
    expect(await matching({eveRecord:'alert'})).toEqual([1,5]);
    expect(await matching({eveSeverity:'1'})).toEqual([1]);
    expect(await matching({eveAction:'blocked'})).toEqual([5]);
    expect(await matching({eveVerdict:'drop'})).toEqual([1]);
    expect(await matching({eveFlowId:'123456789'})).toEqual([1,5,6]);
    expect(await matching({eveSignature:'Synthetic scan'})).toEqual([5]);
    expect(await matching({eveCategory:'Synthetic policy'})).toEqual([1]);
    expect(await matching({eveSource:'192.0.2.10',eveType:'dns'})).toEqual([3]);
    expect(await matching({eveDestination:'198.51.100.40',eveProtocol:'TCP'})).toEqual([1,5,6]);
    const start=Date.parse('2026-01-03T08:12:10Z'),end=start+2000;
    expect(await matching({eveWindow:start+':'+end})).toEqual([1,3]);
  });

  it('distinguishes existing Caddy and Traefik from EVE, rejecting mixtures',()=>{
    expect(detectLogFormat(caddyRow()).format).toBe('caddy-access');
    expect(detectLogFormat(traefikRow()).format).toBe('traefik-access');
    expect(detectLogFormat(eveSample+'\n'+caddyRow()).format).toBe('unknown');
    expect(detectLogFormat(eveSample+'\n'+traefikRow()).format).toBe('unknown');
  });

  it('report labels alerts correctly, not application errors, and includes format details',async()=>{
    const file=new File([eveSample],'eve.json');
    const result=await processLogFile(file,{maxStoredEntries:0});
    const report=await collectReportData(file,result);
    expect(report.analysis).toMatchObject({errorCount:0,mainError:null,physicalLines:6});
    expect(report.details).toContainEqual({label:'Alertas EVE (no equivalen a errores o ataques confirmados)',value:2});
    expect(report.details).toContainEqual({label:'Alertas con veredicto explícito drop',value:1});
    expect(generateMarkdownReport(report)).toContain('Suricata EVE JSON');
    expect(report.context).toEqual([]);
  });

  it('validates the actual Web Worker',async()=>{
    vi.resetModules();
    const response=await new Promise<WorkerResponse>((resolve,reject)=>{
      const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
      vi.stubGlobal('self',scope);
      void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([eveSample],'eve.json'),options:{}}}),reject);
    });
    expect(response).toMatchObject({type:'completed',result:{suricataEve:{events:4,alerts:2}}});
  });

  it('keeps bounded previews/groups, but filters all lines with exact large IDs',async()=>{
    const rows=Array.from({length:2500},(_,i)=>eveFlow.replace('123456789',String(1000+i)));
    rows.push(eveAlert.replace('123456789','9007199254740993'));
    rows.push(eveAlert.replace('123456789','9007199254740992'));
    const file=new File([rows.join('\n')],'eve.json');
    const result=await processLogFile(file);
    expect(result.parsedLines).toBe(2502);
    expect(result.entries).toHaveLength(25);
    expect(result.suricataEve?.flows.omitted).toBe(2002);
    expect(await scanMatches(file,{problem:null,text:'',filters:{eveFlowId:'9007199254740993'}},getEditorAdapter(result.format))).toEqual([2501]);
  });
});
