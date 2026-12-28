import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { processLogFile } from '../processing/processLogFile';
import { AspnetCoreDiagnostics } from './aspnetCoreDiagnostics';

const row = (LogLevel: string, extra: Record<string,unknown> = {}) => JSON.stringify({
  Timestamp:'2026-12-27T13:00:00.125Z', EventId:7, LogLevel, Category:'Demo.Api', Message:'Synthetic', ...extra,
});
describe('ASP.NET native diagnostics', () => {
  const adapter = getEditorAdapter('aspnet-core-json');
  it('uses exact category + EventId, structured RequestId, and explicit exception types only', async () => {
    const file = new File([
      row('Information',{State:{RequestId:'DEMO-1'}}),'\n',
      'malformed synthetic\n',
      row('Error',{Scopes:[{RequestId:'DEMO-1'}],Exception:'System.InvalidOperationException: demo\n at Test()'}),'\n',
      row('Critical',{Category:'Other.Api',Scopes:[{RequestId:'DEMO-12'}],Exception:'Custom exception text'}),'\n',
      row('Warning',{State:{RequestId:'DEMO-1'},Scopes:[{RequestId:'DEMO-2'}],Exception:'System.Exception: demo',Timestamp:'2026-12-27T13:00:00.500'}),'\n',
      row('Debug',{Message:'RequestId DEMO-1 Error',Scopes:[{TraceId:'DEMO-1'}]}),
    ],'native.jsonl');
    const result = await processLogFile(file);
    const summary = result.aspnetCoreDashboard!;
    expect(result.parsedLines).toBe(5);
    expect(result.invalidLines).toBe(1);
    expect(summary).toMatchObject({errors:2,warnings:1,exceptions:3,withoutComparableDate:1,diagnostics:{withRequest:3,untypedExceptions:1,
      requests:{rows:[{name:'DEMO-1',count:2,errors:1,warnings:0,firstLine:1},{name:'DEMO-12',count:1,errors:1,warnings:0,firstLine:4}]},
      pairs:[{category:'Demo.Api',eventId:7,count:1,firstLine:3},{category:'Other.Api',eventId:7,count:1,firstLine:4}]}});
    const query = (filters:Record<string,string>) => scanMatches(file,{text:'',problem:null,filters},adapter);
    expect(await query({aspnetRecord:'valid'})).toEqual([1,3,4,5,6]);
    expect(await query({aspnetRecord:'untyped'})).toEqual([4]);
    expect(await query({aspnetRecord:'no-request'})).toEqual([5,6]);
    expect(await query({requestId:'DEMO-1'})).toEqual([1,3]);
    expect(await query({exceptionType:'System.InvalidOperationException'})).toEqual([3]);
    expect(await query({category:'Demo.Api',eventId:'7',level:'@aspnet-core-errors'})).toEqual([3]);
    const start=Date.parse('2026-12-27T13:00:00Z');
    expect(await query({aspnetRecord:'incident',aspnetWindow:start+':'+(start+1000)})).toEqual([3,4]);
  });

  it('retains clean and empty states, rejects ambiguous, invalid, or oversized request fields',()=>{
    const diagnostic = new AspnetCoreDiagnostics();
    expect(diagnostic.result()).toMatchObject({withRequest:0,pairs:[],requests:{rows:[]},exceptionTypes:{rows:[]}});
    for(const extra of [{State:{RequestId:'a'},Scopes:[{RequestId:'b'}]},{Scopes:[{RequestId:'contains spaces'}]},
      {Scopes:Array.from({length:65},()=>({RequestId:'a'}))},{Message:'RequestId a'},{State:{TraceId:'a'}}]){
      const entry=adapter.parser.parseLine(row('Information',extra),1)!;
      expect(entry.metadata.requestId).toBeUndefined();diagnostic.add(entry);
    }
    const clean=adapter.parser.parseLine(row('Debug',{State:{RequestId:'a'},Scopes:[{RequestId:'a'}]}),2)!;
    expect(clean.metadata.requestId).toBe('a');diagnostic.add(clean);
    expect(diagnostic.result()).toMatchObject({withRequest:1,pairs:[],requests:{rows:[]}});
  });
  it('bounds displayed and tracked keys while retaining incident totals',()=>{
    const diagnostic=new AspnetCoreDiagnostics();
    for(let i=0;i<530;i++) diagnostic.add(adapter.parser.parseLine(row('Error',{EventId:i,State:{RequestId:'req-'+i},Exception:'Demo.Sample'+i+'Exception: demo'}),i+1)!);
    const result=diagnostic.result();
    expect(result.withRequest).toBe(530);
    expect(result.requests.rows).toHaveLength(10);
    expect(result.exceptionTypes.omitted).toBe(520);
    expect(result.omittedPairs).toBe(520);
  });
});
