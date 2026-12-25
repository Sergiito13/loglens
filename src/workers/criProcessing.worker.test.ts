import { describe,expect,it,vi,afterEach } from 'vitest';
import { criSample } from '../core/logs/parsers/fixtures/criFixture';
import { parseCriLine } from '../core/logs/parsers/cri.parser';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import type { WorkerRequest,WorkerResponse } from './logProcessing.types';

afterEach(()=>vi.unstubAllGlobals());

describe('Kubernetes CRI container logs',()=>{
  it('distinguishes CRI from Docker JSON and rejects invalid time/stream/tag',()=>{
    expect(detectLogFormat(criSample).format).toBe('kubernetes-cri');
    expect(detectLogFormat('{"log":"hello","stream":"stdout","time":"2026-12-24T09:00:00Z"}').format).toBe('docker-json-file');
    expect(parseCriLine('2026-02-30T09:00:00Z stdout F invalid',1)).toBeNull();
    expect(parseCriLine('2026-12-24T09:00:00+24:00 stdout F bad',1)).toBeNull();
    expect(parseCriLine('2026-12-24T09:00:00Z other F bad',1)).toBeNull();
    expect(parseCriLine('2026-12-24T09:00:00Z stdout X bad',1)).toBeNull();
    expect(parseCriLine(criSample.split('\n')[0],1)).toMatchObject({timestamp:'2026-12-24T09:00:00.123Z',message:'first ',metadata:{tag:'P',sourceTimestamp:'2026-12-24T10:00:00.123456789+01:00'}});
  });
  it('assembles only same-stream observed P..F, flushes orphans at malformed gaps and EOF and preserves physical lines',async()=>{
    const file=new File(['\uFEFF',criSample.replaceAll('\n','\r\n')],'container.log');
    const valid:number[]=[];
    const result=await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1},line=>valid.push(line));
    expect(result).toMatchObject({format:'kubernetes-cri',parsedLines:6,invalidLines:1,truncatedEntries:true,
      levelCounts:{stdout:3,stderr:3},cri:{physical:6,partialLines:3,complete:3,incomplete:2,assembled:1,stdout:1,stderr:2}});
    expect(valid).toEqual([1,2,3,4,6,7]);
    expect(result.cri?.recent).toContainEqual(expect.objectContaining({line:1,lastLine:3,message:'first second',fragments:2,complete:true,stream:'stdout'}));
    expect(result.cri?.recent).toContainEqual(expect.objectContaining({line:4,lastLine:4,complete:false,stream:'stderr'}));
    expect(result.cri?.recent).toContainEqual(expect.objectContaining({line:7,complete:false}));
    expect(result.cri?.temporal.all.buckets.reduce((sum,b)=>sum+b.stdout+b.stderr,0)).toBe(3);
    const adapter=getEditorAdapter(result.format),query={problem:null,text:'',filters:{}};
    expect(await scanMatches(file,{...query,filters:{tag:'P',stream:'stdout'}},adapter)).toEqual([1,7]);
    expect(await scanMatches(file,{...query,text:'diagnostic note'},adapter)).toEqual([2]);
  });
  it('does not merge across decreasing time and bounds the assembled preview',async()=>{
    const file=new File([
      '2026-12-24T09:00:01Z stdout P '+ 'a'.repeat(600)+'\n',
      '2026-12-24T09:00:01.500000002Z stdout P b\n',
      '2026-12-24T09:00:01.500000001Z stdout F c',
    ],'container.log');
    const result=await processLogFile(file);
    expect(result.cri).toMatchObject({complete:1,incomplete:1,assembled:0});
    expect(result.cri?.recent[1]).toMatchObject({line:1,lastLine:2,fragments:2,truncated:true,complete:false});
    expect(result.cri?.recent[1].message).toHaveLength(512);
  });
  it('uses the actual processing worker',async()=>{
    vi.resetModules();
    const response=await new Promise<WorkerResponse>((resolve,reject)=>{
      const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
      vi.stubGlobal('self',scope);
      void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([criSample],'container.log'),options:{}}}),reject);
    });
    expect(response).toMatchObject({type:'completed',result:{cri:{physical:6,complete:3,incomplete:2}}});
  });
  it('handles 50,000 physical fragments with exact logical counts and bounded previews',async()=>{
    const count=50_000;
    const rows=Array.from({length:count},(_,i)=>'2026-12-24T09:00:00Z stdout '+(i%2?'F':'P')+' synthetic '+i);
    const result=await processLogFile(new File([rows.join('\n')],'container.log'));
    expect(result).toMatchObject({parsedLines:count,invalidLines:0,truncatedEntries:true,cri:{physical:count,partialLines:count/2,complete:count/2,assembled:count/2,incomplete:0}});
    expect(result.entries).toHaveLength(25);
    expect(result.cri?.recent).toHaveLength(10);
  },20_000);
});
