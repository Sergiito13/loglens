import { describe, expect, it, vi, afterEach } from 'vitest';
import { dockerJsonSample } from '../core/logs/parsers/fixtures/dockerJsonFixture';
import { parseDockerJsonLine } from '../core/logs/parsers/dockerJson.parser';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('Docker native json-file driver', () => {
  it('distinguishes Docker Compose, rejects invalid date/stream and retains nanosecond timestamp and decoded message', () => {
    expect(detectLogFormat(dockerJsonSample).format).toBe('docker-json-file');
    expect(detectLogFormat('demo | 2026-12-24T09:00:00.123Z text').format).toBe('docker-compose');
    expect(parseDockerJsonLine(JSON.stringify({log:'x',stream:'other',time:'2026-12-24T09:00:00Z'}),1)).toBeNull();
    expect(parseDockerJsonLine(dockerJsonSample.split('\n')[4],5)).toBeNull();
    expect(parseDockerJsonLine(dockerJsonSample.split('\n')[0],1)).toMatchObject({level:'stdout',message:'Hello café',metadata:{sourceTimestamp:'2026-12-24T09:00:00.123456789Z',terminated:true,multiline:false}});
    expect(parseDockerJsonLine(dockerJsonSample.split('\n')[3],4)).toMatchObject({message:'same fragment after rotation',metadata:{multiline:false,terminated:true}});
  });
  it.each(['container-json.log','container-json.log.1','container.json','container.jsonl','container.ndjson'])('streams %s with exact physical line numbers and no severity', async name => {
    expect(acceptsLogFilename(name)).toBe(true);
    const file = new File(['\uFEFF',dockerJsonSample.replaceAll('\n','\r\n')],name);
    const valid: number[] = [];
    const result = await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1},line=>valid.push(line));
    expect(result).toMatchObject({format:'docker-json-file',parsedLines:4,invalidLines:1,truncatedEntries:true,levelCounts:{stdout:3,stderr:1},
      dockerJson:{records:4,stdout:3,stderr:1,multiline:1,unterminated:1}});
    expect(result.temporal).toBeUndefined();
    expect(result.dockerJson?.temporal.all.buckets.reduce((sum,b)=>sum+b.stderr,0)).toBe(1);
    expect(valid).toEqual([1,2,3,4]);
    const adapter = getEditorAdapter(result.format);
    const query = {problem:null,text:'',filters:{}};
    expect(await scanMatches(file,{...query,filters:{stream:'stderr'}},adapter)).toEqual([2]);
    expect(await scanMatches(file,{...query,filters:{shape:'multiline'}},adapter)).toEqual([2]);
    expect(await scanMatches(file,{...query,text:'second line'},adapter)).toEqual([2]);
    expect(await scanMatches(file,{...query,filters:{shape:'unterminated'}},adapter)).toEqual([3]);
  });
  it('uses the real processing worker', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve,reject) => {
      const scope = { onmessage:null as ((request:{data:WorkerRequest})=>void)|null,
        postMessage(message:WorkerResponse){if(message.type!=='progress') resolve(message);} };
      vi.stubGlobal('self',scope);
      void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([dockerJsonSample],'container-json.log'),options:{}}}),reject);
    });
    expect(response).toMatchObject({type:'completed',result:{dockerJson:{records:4,stderr:1}}});
  });
  it('retains bounded previews and exact aggregation at 50,000 records', async () => {
    const count=50_000;
    const rows=Array.from({length:count},(_,i)=>JSON.stringify({log:'Synthetic '+i+'\n',stream:i%2?'stderr':'stdout',time:'2026-12-24T09:00:00Z'}));
    const file=new File([rows.join('\n')],'container-json.log');
    const result=await processLogFile(file);
    expect(result).toMatchObject({parsedLines:count,invalidLines:0,truncatedEntries:true,dockerJson:{records:count,stdout:count/2,stderr:count/2,multiline:0,unterminated:0}});
    expect(result.entries).toHaveLength(25);
    expect(result.dockerJson?.recent).toHaveLength(10);
    expect(await scanMatches(file,{problem:null,text:'Synthetic 49999',filters:{stream:'stderr'}},getEditorAdapter(result.format))).toEqual([count]);
  },20_000);
});
