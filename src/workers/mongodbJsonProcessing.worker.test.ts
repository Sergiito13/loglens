import { afterEach, describe, expect, it, vi } from 'vitest';
import { mongoRecord, mongodbSample } from '../core/logs/parsers/fixtures/mongodbJsonFixture';
import { parseMongodbJsonLine } from '../core/logs/parsers/mongodbJson.parser';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import { createMongoErrorPeakRange } from '../core/logs/processing/tableTimeRange';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('MongoDB native structured diagnostics', () => {
  it('distinguishes native records from generic JSON, profiler and existing Docker/Nextcloud logs', () => {
    expect(detectLogFormat(mongodbSample).format).toBe('mongodb-json');
    const docker = JSON.stringify({log:'Synthetic',stream:'stdout',time:'2026-12-26T10:00:00Z'});
    expect(detectLogFormat(docker).format).toBe('docker-json-file');
    expect(detectLogFormat(mongoRecord() + '\n' + docker).format).toBe('unknown');
    expect(detectLogFormat(JSON.stringify({timestamp:'2026-12-26T10:00:00Z',level:'ERROR',message:'Generic'})).format).toBe('unknown');
    expect(parseMongodbJsonLine(JSON.stringify({ts:{$date:'2026-12-26T10:00:00Z'},op:'query',ns:'demo.items',millis:120}),1)).toBeNull();
  });
  it.each([
    {t:{$date:'2026-02-30T10:00:00Z'}}, {t:{$date:'2026-12-26T10:00:00'}}, {t:{$date:'2026-12-26T10:00:00+24:00'}},
    {t:{$date:'2026-12-26T10:00:00+01:60'}}, {t:{$date:'2026-12-26T25:00:00Z'}},
    {s:'ERROR'}, {c:'generic'}, {id:'123'}, {id:1.5}, {ctx:null}, {msg:null}, {attr:[]},
  ])('rejects invalid structured record %j', overrides => {
    expect(parseMongodbJsonLine(mongoRecord(overrides),1)).toBeNull();
  });
  it('normalizes offsets, keeps physical source and debug verbosity, refuses oversized lines and invented durations', () => {
    const raw = mongoRecord({t:{$date:'2026-12-26T10:00:00.123-0130'},s:'D5',attr:{durationMillis:-1}});
    expect(parseMongodbJsonLine(raw,41)).toMatchObject({lineNumber:41,timestamp:'2026-12-26T11:30:00.123Z',level:'DEBUG',raw,
      metadata:{sourceTimestamp:'2026-12-26T10:00:00.123-0130',severityCode:'D5',slowQuery:false}});
    expect(parseMongodbJsonLine(raw,41)?.metadata.durationMillis).toBeUndefined();
    expect(parseMongodbJsonLine(mongoRecord({msg:'x'.repeat(1024*1024)}),1)).toBeNull();
    expect(parseMongodbJsonLine(mongoRecord({s:'D'}),2)?.level).toBe('DEBUG');
    expect(parseMongodbJsonLine(mongoRecord({msg:'Slow query',attr:{durationMillis:'42'}}),4)?.metadata.durationMillis).toBeUndefined();
  });
  it.each(['mongod.log','mongos.log.2026-12-26T10-00-00','mongod.json','mongo.jsonl','mongo.ndjson'])('processes %s through streaming analysis and exact original lines', async name => {
    expect(acceptsLogFilename(name)).toBe(true);
    const file = new File(['\uFEFF',mongodbSample.replaceAll('\n','\r\n')],name);
    const valid: number[]=[];
    const result = await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1},line=>valid.push(line));
    expect(result).toMatchObject({format:'mongodb-json',parsedLines:8,invalidLines:1,totalNonEmptyLines:9,truncatedEntries:true,
      levelCounts:{INFO:4,ERROR:1,WARNING:1,FATAL:1,DEBUG:1},mongodbJson:{events:8,errors:2,warnings:1,slowQueries:3,timedSlowQueries:2,slowP95Ms:250,slowMaxMs:250}});
    expect(result.mongodbJson?.latestErrors.map(e=>e.line)).toEqual([7,2]);
    expect(result.mongodbJson?.slowest.map(q=>q.line)).toEqual([10,5]);
    expect(result.temporal?.totalDated).toBe(8);
    expect(result.temporal?.all.buckets.reduce((sum,b)=>sum+b.counts.error,0)).toBe(2);
    expect(valid).toEqual([1,2,4,5,6,7,8,10]);
    const adapter=getEditorAdapter(result.format);
    const query={problem:null,text:'',filters:{}};
    expect(await scanMatches(file,{...query,filters:{slowQuery:'true'}},adapter)).toEqual([5,6,10]);
    expect(await scanMatches(file,{...query,filters:{context:'conn1',component:'COMMAND'}},adapter)).toEqual([5,6,10]);
    expect(await scanMatches(file,{...query,filters:{eventId:'1002'}},adapter)).toEqual([2]);
    expect(await scanMatches(file,{...query,text:'synthetic planner metric'},adapter)).toEqual([8]);
    expect(await scanMatches(file,{...query,filters:{namespace:'demo.orders'}},adapter)).toEqual([10]);
    const peakRange = createMongoErrorPeakRange(Date.parse('2026-12-26T10:00:01Z'),Date.parse('2026-12-26T10:00:01Z'));
    expect(await scanMatches(file,{...query,peakRange},adapter)).toEqual([2]);
  });
  it('includes the common report with independent slow-query counts and no inferred severity', async () => {
    const file=new File([mongodbSample],'mongo.log');
    const result=await processLogFile(file,{maxStoredEntries:0});
    const report=await collectReportData(file,result);
    expect(report.analysis).toMatchObject({errorCount:2,physicalLines:10,mainError:{line:2,message:'Synthetic storage error'}});
    expect(report.context.map(row=>row.line)).toEqual([1,2,3,4]);
    expect(report.details).toContainEqual({label:'Consultas lentas registradas por MongoDB',value:3});
    expect(report.details).toContainEqual({label:'Consulta lenta máxima (ms)',value:250});
    expect(generateMarkdownReport(report)).toContain('MongoDB / JSON log');
  });
  it('uses the real processing worker', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve,reject) => {
      const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress') resolve(message);}};
      vi.stubGlobal('self',scope);
      void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([mongodbSample],'mongo.log'),options:{}}}),reject);
    });
    expect(response).toMatchObject({type:'completed',result:{mongodbJson:{events:8,errors:2,slowQueries:3}}});
  });
  it('keeps bounded previews, context cardinality and whole-file totals on 50,000 records', async () => {
    const count=50_000;
    const rows=Array.from({length:count},(_,i)=>mongoRecord({ctx:'conn'+i, s:i%10===0?'E':'I',msg:i%10===0?'Synthetic error':'Synthetic '+i}));
    const file=new File([rows.join('\n')],'mongo.log');
    const result=await processLogFile(file);
    expect(result).toMatchObject({parsedLines:count,invalidLines:0,truncatedEntries:true,mongodbJson:{events:count,errors:count/10,omittedContexts:count-500}});
    expect(result.entries).toHaveLength(25);
    expect(result.mongodbJson?.latestErrors).toHaveLength(10);
    expect(result.mongodbJson?.contexts).toHaveLength(12);
    expect(await scanMatches(file,{problem:null,text:'Synthetic 49999',filters:{context:'conn49999'}},getEditorAdapter(result.format))).toEqual([count]);
  },20_000);
});
