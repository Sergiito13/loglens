import { describe,expect,it } from 'vitest';
import { ZeekConnAggregator } from './zeekConnSummary';
import { parseZeekConnJson } from '../parsers/zeekConn.parser';

const sample={ts:1760000000,uid:'CA','id.orig_h':'192.0.2.1','id.orig_p':32768,'id.resp_h':'198.51.100.1','id.resp_p':443,proto:'tcp',conn_state:'SF'};
function add(agg:ZeekConnAggregator,extra:Record<string,unknown>,line:number){
  const entry=parseZeekConnJson(JSON.stringify({...sample,...extra}),line)!;
  agg.add(entry);
}

describe('ZeekConnAggregator',()=>{
 it('distinguishes states, count coverage and exact bigint totals',()=>{
   const agg=new ZeekConnAggregator();
   add(agg,{orig_bytes:Number.MAX_SAFE_INTEGER, resp_bytes:0, duration:0, orig_pkts:3},5);
   add(agg,{orig_bytes:10, conn_state:'S0', duration:2, resp_pkts:0},7);
   add(agg,{orig_bytes:null, conn_state:'REJ'},11);
   add(agg,{conn_state:'OTH'},14);
   add(agg,{conn_state:null},15);
   const summary=agg.result();
   expect(summary.connections).toBe(5);
   expect(summary.incomplete).toBe(3);
   expect(summary.categories).toEqual({complete:1,noReply:1,rejected:1,reset:0,partial:1,unknown:1});
   expect(summary.counters.origBytes).toEqual({sum:'9007199254741001',samples:2});
   expect(summary.counters.respBytes).toEqual({sum:'0',samples:1});
   expect(summary.counters.respPackets).toEqual({sum:'0',samples:1});
   expect(summary.payloadRecords).toBe(2);
   expect(summary.durationSamples).toBe(2);
   expect(summary.p95Seconds).toBe(2);
   expect(summary.longest[0].line).toBe(7);
   expect(summary.rankings.respPort[0]).toMatchObject({name:'443',count:5,line:5});
 });
 it('returns null rather than zero latency for empty or undated records',()=>{
   const empty=new ZeekConnAggregator().result();
   expect(empty.connections).toBe(0);
   expect(empty.p95Seconds).toBeNull();
   expect(empty.counters.origBytes.samples).toBe(0);
   expect(empty.longest).toEqual([]);
 });
 it('bounds rankings, preserves counters and counts out-of-cap records',()=>{
   const agg=new ZeekConnAggregator();
   for(let i=0;i<530;i++)add(agg,{'id.resp_p':i},i+1);
   expect(agg.result()).toMatchObject({connections:530,omitted:{respPort:18}});
 });
});
