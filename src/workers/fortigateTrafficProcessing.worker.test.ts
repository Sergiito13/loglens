import { afterEach,describe,expect,it,vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import type { EditorFilterValues } from '../core/editor/adapters/types';
import { scanMatches } from '../core/editor/relatedIndex';
import { reportDetails } from '../core/logs/report/reportData';
import { FortigateTrafficAggregator } from '../core/logs/analysis/fortigateTrafficSummary';
import { parseFortigateTrafficLine } from '../core/logs/parsers/fortigateTraffic.parser';
import type { WorkerRequest,WorkerResponse } from './logProcessing.types';
afterEach(()=>vi.unstubAllGlobals());
const header='date=2026-03-01 time=14:30:01 tz="+0100" logid="0000000013" type="traffic" subtype="forward" level="notice" vd="root" srcip=192.0.2.3 dstip=2001:db8::5 proto=6 policyid=0 service="HTTPS"';
const lines=[header+' action="close" sentbyte=18446744073709551615 rcvdbyte=0',header+' action="deny" sentbyte=7', '', 'bad row', header+' action="close" utmaction="block"'];
describe('FortiOS stream, exact drilldown and report',()=>{
 it('preserves physical line positions, exact counters and bounded retention',async()=>{
   const file=new File([lines.join('\r\n')],'traffic.log');
   const physical:number[]=[];
   const result=await processLogFile(file,{maxStoredEntries:1,chunkSizeBytes:7},line=>physical.push(line));
   expect(result).toMatchObject({format:'fortigate-traffic',parsedLines:3,invalidLines:1,truncatedEntries:true,fortigateTraffic:{records:3,categories:{allowed:2,denied:1},bytesRecords:2,utmBlocks:1,counters:{sentBytes:{sum:'18446744073709551622',samples:2},receivedBytes:{sum:'0',samples:1}}}});
   expect(physical).toEqual([1,2,5]);expect(result.issues[0]?.lineNumber).toBe(4);
   const adapter=getEditorAdapter('fortigate-traffic');
   for(const [filters,expected] of [
      [{ftCategory:'denied'},[2]], [{ftRecord:'utm'},[5]], [{ftRecord:'bytes'},[1,2]], [{ftRecord:'invalid'},[4]], [{'ft-policy':'root · 0'},[1,2,5]], [{'ft-service':'HTTPS'},[1,2,5]],
   ] as const)expect(await scanMatches(file,{problem:null,text:'',filters:filters as EditorFilterValues},adapter,undefined,7)).toEqual(expected);
   expect(reportDetails(result)).toContainEqual({label:'Denegaciones explícitas (action=deny)',value:1});
   expect(reportDetails(result)).toContainEqual({label:'sentBytes (suma exacta)',value:'18446744073709551622'});
 });
 it('executes the actual worker entry point',async()=>{
   vi.resetModules();
   const response=await new Promise<WorkerResponse>((resolve,reject)=>{
     const scope={onmessage:null as ((request:{data:WorkerRequest})=>void)|null,postMessage(message:WorkerResponse){if(message.type!=='progress')resolve(message);}};
     vi.stubGlobal('self',scope);
     void import('./logProcessing.worker').then(()=>scope.onmessage!({data:{type:'start',file:new File([lines.join('\n')],'traffic.log'),options:{}}}),reject);
   });
   expect(response).toMatchObject({type:'completed',result:{format:'fortigate-traffic',fortigateTraffic:{records:3}}});
 });
 it('bounds rankings, leaves missing explicitly separate, handles no records and no denials',()=>{
  const aggregator=new FortigateTrafficAggregator();
  expect(aggregator.result()).toMatchObject({records:0,bytesRecords:0,categories:{denied:0}});
  for(let i=0;i<520;i++) aggregator.add(parseFortigateTrafficLine(header.replace('policyid=0','policyid='+i)+' action="accept"',i+1)!);
  const s=aggregator.result();expect(s.categories.denied).toBe(0);expect(s.omitted.policy).toBe(8);expect(s.rankings.policy).toHaveLength(8);expect(s.missing.srcintf).toBe(520);
 });
});