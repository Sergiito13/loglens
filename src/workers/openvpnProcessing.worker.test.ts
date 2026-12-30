import { describe,expect,it } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { reportDetails } from '../core/logs/report/reportData';
import { OpenvpnAggregator } from '../core/logs/analysis/openvpnSummary';
import { parseOpenvpnLine } from '../core/logs/parsers/openvpn.parser';
const date='2026-12-30 10:00:00 ';
const peer='client-a/192.0.2.1:12345 ';
const text=[date+'OpenVPN 2.6.14 x86_64-pc-linux-gnu',date+peer+"TLS: Username/Password authentication succeeded for username 'demo'",date+peer+"TLS: Username/Password authentication failed for username 'demo'",date+peer+'TLS Error: TLS handshake failed','broken record','',date+peer+'SIGTERM[soft,ping-restart] received, client-instance exiting'].join('\r\n');
describe('OpenVPN streaming, report and editor',()=>{
 it('preserves physical line ranges, avoids unzoned temporal aggregation and filters exactly',async()=>{
  const file=new File(['\uFEFF',text],'openvpn.log');
  const lines:number[]=[];
  const result=await processLogFile(file,{maxStoredEntries:1,chunkSizeBytes:7},line=>lines.push(line));
  expect(result).toMatchObject({format:'openvpn',parsedLines:5,invalidLines:1,openvpn:{records:5,explicitZone:0,categories:{authSuccess:1,authFailure:1,tlsError:1,disconnect:1}}});
  expect(result.temporal).toBeUndefined();
  expect(lines).toEqual([1,2,3,4,7]);
  expect(reportDetails(result)).toContainEqual({label:'Registros de fallo de autenticación',value:1});
  const adapter=getEditorAdapter('openvpn');
  expect(await scanMatches(file,{problem:null,text:'',filters:{openvpnCategory:'authFailure'}},adapter,undefined,7)).toEqual([3]);
  expect(await scanMatches(file,{problem:null,text:'',filters:{openvpnUsername:'demo'}},adapter,undefined,7)).toEqual([2,3]);
 });
 it('keeps bounded rankings and no invented observations',()=>{
  const a=new OpenvpnAggregator();
  expect(a.result()).toMatchObject({records:0,explicitZone:0,latestErrors:[]});
  for(let i=0;i<600;i++){
   const line=parseOpenvpnLine(date+peer+"TLS: Username/Password authentication failed for username 'demo-"+i+"'",i+1)!;
   a.add(line);
  }
  expect(a.result()).toMatchObject({records:600,omitted:{username:88},categories:{authFailure:600}});
  expect(a.result().rankings.username).toHaveLength(8);
  expect(a.result().latestErrors[0].line).toBe(600);
 });
});