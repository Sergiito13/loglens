import { expect, it } from 'vitest';
import { parseBind9QueryLine } from './bind9Query.parser';
import { detectLogFormat } from '../detection/detectLogFormat';
import { Bind9QueryAggregator } from '../analysis/bind9QuerySummary';
import { bind9QueryEditorAdapter } from '../../editor/adapters/bind9Query.adapter';
import { prepareExport } from '../../export/anonymize';

const line = '01-Jan-2027 08:53:22.456 queries: info: client @0x123abc 192.0.2.10#12345 (private.example): query: private.example IN AAAA +E(0)K (198.51.100.1)';
const v6 = 'client @0x456def 2001:db8::1#65535 (other.example.): query: other.example. IN TYPE65400 -SETD (2001:db8::53) [ECS 2001:db8::/32/0]'.replace('SETD','STDC');
it('parses observed client, DNS query and wall timestamp without response inference', () => {
  expect(parseBind9QueryLine(line, 9)).toMatchObject({
    format:'bind9-query', lineNumber:9, raw:line, timestamp:'2027-01-01T08:53:22.456', level:'INFO',
    metadata:{client:'192.0.2.10',clientPort:12345,domain:'private.example',recordClass:'IN',recordType:'AAAA',flags:'+E(0)K',destination:'198.51.100.1',recursionDesired:true,tcp:false,ecs:null}
  });
  expect(parseBind9QueryLine(v6, 2)).toMatchObject({timestamp:null,metadata:{client:'2001:db8::1',domain:'other.example.',recordType:'TYPE65400',tcp:true,recursionDesired:false,ecs:'2001:db8::/32/0'}});
  expect(parseBind9QueryLine(line.replace('01-Jan-2027 08:53:22.456','2027-01-01T08:53:22.456+01:00'),1)?.timestamp).toBe('2027-01-01T07:53:22.456Z');
});
it('rejects invalid addresses, ports, malformed timestamps and non-query messages', () => {
  for (const bad of [line.replace('#12345','#99999'),line.replace('192.0.2.10','192.0.2.999'),line.replace('01-Jan','30-Feb'),line.replace('(private.example)','(different.example)'),line.replace('query:','query failed:'),line+' arbitrary trailer',v6.replace('[ECS 2001:db8::/32/0]','[ECS 2001:db8::/129/0]'),line.replace('+E(0)K','+X')]) expect(parseBind9QueryLine(bad,1)).toBeNull();
});
it('detects native BIND records without classifying unrelated logs', () => {
  expect(detectLogFormat(line+'\n'+v6).format).toBe('bind9-query');
  expect(detectLogFormat('Jan  1 08:00:00 host named[1]: query failed (SERVFAIL)').format).not.toBe('bind9-query');
});
it('aggregates records and bounded rankings; editor filters exact observed names', () => {
  const aggregate = new Bind9QueryAggregator();
  aggregate.add(parseBind9QueryLine(line,1)!);
  aggregate.add(parseBind9QueryLine(v6,2)!);
  aggregate.add(parseBind9QueryLine(line,3)!);
  expect(aggregate.result()).toMatchObject({records:3,tcp:1,recursionDesired:2,rankings:{domain:[{name:'private.example',count:2,line:1},{name:'other.example.',count:1,line:2}]}});
  const filter = bind9QueryEditorAdapter.filters.find(f=>f.id==='bindDomain')!;
  expect(filter.matches(parseBind9QueryLine(line,1)!,'private.example')).toBe(true);
  expect(filter.matches(parseBind9QueryLine(line,1)!,'example')).toBe(false);
  for(let i=0;i<513;i++) aggregate.add(parseBind9QueryLine(line.replaceAll('private.example',`name-${i}.example`),i+4)!);
  expect(aggregate.result().omitted.domain).toBe(3);
});
it('anonymous raw projection removes domains, endpoints, ECS and malformed lines',async()=>{
  const text=line+'\n'+v6+'\nmalformed private.secret\n';
  const output=await prepareExport({kind:'file',format:'bind9-query',file:new File([text],'customer.log')});
  for(const secret of ['private.example','192.0.2.10','198.51.100.1','other.example','2001:db8','private.secret','customer.log','123abc'])expect(output.text).not.toContain(secret);
  expect(output.counts.omitted).toBe(3);
});
it('navigates exact original lines by domain filter across small chunk boundaries',async()=>{
 const {scanMatches}=await import('../../editor/relatedIndex');
 const file=new File([line+'\r\n'+v6+'\r\nmalformed\r\n'+line],'fixture.log');
 const result=await scanMatches(file,{problem:null,text:'',filters:{bindDomain:'private.example'}},bind9QueryEditorAdapter,undefined,7);
 expect(result).toEqual([1,4]);
});
