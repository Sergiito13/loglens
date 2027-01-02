import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { processLogFile } from '../processing/processLogFile';
import { collectReportData } from '../report/collectReportData';
import { prepareHtmlReport } from '../report/reportHtml';
import { prepareReportCsv } from '../report/reportCsv';
import { prepareExport } from '../../export/anonymize';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
const hit='1798880000.123 42 192.0.2.1 TCP_HIT/200 4096 GET https://private.example/path?secret=squid-secret-marker private-user HIER_NONE/- text/html';
const miss='1798880001.004 250 2001:db8::1 TCP_MISS/503 8192 GET https://private.example/other private-user HIER_DIRECT/198.51.100.2 text/plain';
const denied='1798880002.000 3 192.0.2.1 TCP_DENIED/403 100 CONNECT private.example:443 - HIER_NONE/- -';
const udp='1798880003.000 0 192.0.2.1 UDP_HIT/000 0 ICP_QUERY http://private.example/cache - HIER_NONE/- -';
const proxy='1798880004.000 1 192.0.2.1 NONE_NONE/600 42 - error:invalid-request - HIER_NONE/- -';
const malformed='unparsed private-data';
const file=new File([hit,miss,denied,udp,proxy,malformed].map(x=>x+'\r\n'),'private-file.log');
describe('Squid native access.log',()=>{
 it('detects native format, rejects mixed and preserves observed fields',()=>{
  expect(detectLogFormat(hit+'\n'+miss).format).toBe('squid-access');
  expect(detectLogFormat(hit+'\n192.0.2.1 - - [01/Jan/2027:00:00:00 +0000] "GET / HTTP/1.1" 200 512').format).toBe('unknown');
  const parser=getEditorAdapter('squid-access').parser;
  expect(parser.parseLine(hit,14)).toMatchObject({lineNumber:14, timestamp:new Date(1798880000123).toISOString(),metadata:{elapsedMs:42,status:200,bytes:4096,client:'192.0.2.1',resultTag:'TCP_HIT',method:'GET',uri:'https://private.example/path?secret=squid-secret-marker',ident:'private-user',hierarchy:'HIER_NONE',peer:null,mediaType:'text/html'}});
  expect(parser.parseLine(udp,3)?.metadata.status).toBe(0);
  expect(parser.parseLine(proxy,4)?.metadata.status).toBe(600);
  for(const record of [hit.replace('42 192','-42 192'),hit.replace('TCP_HIT/200','BOGUS/200'),hit.replace('TCP_HIT/200','TCP_HIT/099'),hit.replace('4096','9007199254740992'),hit.replace('192.0.2.1','192.0.2.999'),hit+' [header] [header]']) expect(parser.parseLine(record,1)).toBeNull();
 });
 it('counts entire file with bounded preview and exact bytes',async()=>{
  const result=await processLogFile(file,{chunkSizeBytes:7,maxStoredEntries:1});
  expect(result).toMatchObject({format:'squid-access',parsedLines:5,invalidLines:1,squid:{records:5,bytes:'12430',hits:2,misses:1,denied:1,status4xx:1,status5xx:1,statusUnknown:1,statusOther:1,maxMs:250}});
  expect(result.entries).toHaveLength(1);
  const report=await collectReportData(file,result);
  expect(report.context).toEqual([]);
  expect(report.analysis).toMatchObject({errorCount:3});
  const outputs=[prepareHtmlReport(report,true).html,prepareReportCsv(report,'details',true).text,(await prepareExport({kind:'report',data:report})).text];
  for(const output of outputs){expect(output).toContain('Squid');for(const secret of ['192.0.2.1','2001:db8::1','198.51.100.2','private.example','private-user','private-data','private-file','squid-secret-marker'])expect(output).not.toContain(secret);}
 });
 it('opens exact physical lines and projects safe raw fields only',async()=>{
  const adapter=getEditorAdapter('squid-access');
  const query=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter,undefined,7);
  expect(await query({squidStatus:'503'})).toEqual([2]);
  expect(await query({squidClient:'192.0.2.1'})).toEqual([1,3,4,5]);
  expect(await query({squidRecord:'invalid'})).toEqual([6]);
  const out=await prepareExport({kind:'file',file,format:'squid-access'});
  const rows=out.text.trim().split(/\r?\n/u);
  expect(JSON.parse(rows[0])).toMatchObject({status:200,elapsedMs:42,bytes:4096,resultTag:'TCP_HIT',method:'GET',hierarchy:'HIER_NONE'});
  expect(rows[5]).toBe('[Registro no interpretado omitido]');
  for(const secret of ['private.example','private-user','private-data','192.0.2.1','2001:db8::1','198.51.100.2','squid-secret-marker']) expect(out.text).not.toContain(secret);
  expect(await file.text()).toContain('private-user');
 });
});


it('supports documented optional tags and 000 filter, rejects unsafe field limits and omits arbitrary tokens',async()=>{
 const adapter=getEditorAdapter('squid-access'), parser=adapter.parser;
 expect(parser.parseLine(hit.replace('TCP_HIT','NONE').replace('/200','/000'),1)?.metadata.status).toBe(0);
 expect(parser.parseLine(hit.replace('TCP_HIT','TCP_ASYNC_REFRESH_UNMODIFIED'),1)?.metadata.resultTag).toBe('TCP_ASYNC_REFRESH_UNMODIFIED');
 const custom=hit.replace('TCP_HIT','TCP_HIT_SECRETWORD').replace(' GET ',' SECRETMETHOD ').replace('HIER_NONE/-','HIER_SECRETWORD/-').replace('text/html','SECRETCONTENT');
 const exported=await prepareExport({kind:'rows',format:'squid-access',rows:[{number:1,text:custom}]});
 expect(JSON.parse(exported.text)).toMatchObject({resultTag:null,method:null,hierarchy:null});
 expect(exported.text).not.toContain('SECRET');
 expect(await scanMatches(file,{problem:null,text:'',filters:{squidStatus:'000'}},adapter)).toEqual([4]);
 expect(parser.parseLine(hit.replace('TCP_HIT','TCP_SECRETWORD'),1)).toBeNull();
 expect(parser.parseLine(hit.replace('1798880000.123','253402300800.123'),1)).toBeNull();
 expect(parser.parseLine(hit.replace('https://private.example/path?secret=squid-secret-marker','x'.repeat(8193)),1)).toBeNull();
});
it('keeps huge safe-integer bytes exact across records and bounds group cardinality',async()=>{
 const rows=Array.from({length:510},(_,i)=>hit.replace('192.0.2.1','2001:db8::'+i.toString(16)).replace('4096','9007199254740991'));
 const huge=new File([rows.join('\n')],'access.log');
 const result=await processLogFile(huge);
 expect(result.squid?.bytes).toBe((9007199254740991n*510n).toString());
 expect(result.squid?.client.omitted).toBe(10);
 expect(result.entries).toHaveLength(25);
 expect(await scanMatches(huge,{problem:null,text:'',filters:{squidClient:'2001:db8::1fd'}},getEditorAdapter('squid-access'))).toEqual([510]);
});

it('never exports arbitrary method names from the report main error',async()=>{
 const hostile=new File([miss.replace(' GET ',' SECRETMETHOD ')+'\n'+hit],'synthetic.log');
 const result=await processLogFile(hostile);
 const report=await collectReportData(hostile,result);
 expect(result.format).toBe('squid-access');
 expect(report.analysis.mainError).toMatchObject({line:1,metadata:{status:503}});
 expect(report.analysis.mainError?.metadata).not.toHaveProperty('method');
 expect(report.details.map(detail=>detail.value)).not.toContain('SECRETMETHOD');
 for (const output of [prepareHtmlReport(report,true).html,prepareReportCsv(report,'details',true).text,(await prepareExport({kind:'report',data:report})).text]) expect(output).not.toContain('SECRETMETHOD');
});
