import {describe,expect,it} from 'vitest';
import {detectLogFormat} from '../detection/detectLogFormat';
import {logParsers} from './index';
import {processLogFile} from '../processing/processLogFile';
import {getEditorAdapter} from '../../editor/adapters/registry';
import {scanMatches} from '../../editor/relatedIndex';
import {reportDetails} from '../report/reportData';
const fields='date time action protocol src-ip dst-ip src-port dst-port size tcpflags tcpsyn tcpack tcpwin icmptype icmpcode info path pid';
const header=['#Version: 1.5','#Software: Microsoft Windows Firewall','#Time Format: Local','#Fields: '+fields];
const allow='2026-12-31 16:00:00 ALLOW TCP 192.0.2.1 198.51.100.1 1234 443 0 - 0 0 0 - - - SEND 100';
const drop='2026-12-31 16:01:00 DROP ICMP fe80::1 ff02::1 - - 84 - - - - 130 0 - RECEIVE -';
const unknown='2026-12-31 16:02:00 FUTURE 2 192.0.2.1 198.51.100.1 - - - - - - - - - - OTHER -';
const sample=[...header,allow,drop,unknown,'bad row','#Fields: '+fields.split(' ').reverse().join(' '),allow.split(' ').reverse().join(' ')].join('\r\n');
describe('native Windows Firewall',()=>{
 it('detects native field schema, not isolated rows or unrelated W3C',()=>{
   expect(detectLogFormat(sample).format).toBe('windows-firewall');
   expect(detectLogFormat(allow).format).not.toBe('windows-firewall');
   expect(detectLogFormat('#Fields: date time cs-method cs-uri-stem sc-status\n2026-12-31 16:00:00 GET / 200').format).not.toBe('windows-firewall');
   expect(detectLogFormat(sample.replace('Microsoft Windows Firewall','Other software')).format).not.toBe('windows-firewall');
 });
 it('streams records with physical lines, local timestamps, missing ports and distinct unknown decisions',async()=>{
   const file=new File(['\uFEFF',sample],'input.log');
   const result=await processLogFile(file,{chunkSizeBytes:5,maxStoredEntries:10});
   expect(result).toMatchObject({format:'windows-firewall',parsedLines:4,invalidLines:1,windowsFirewall:{records:4,actions:{allow:2,drop:1,unknown:1}}});
   expect(result.entries.map(e=>e.lineNumber)).toEqual([5,6,7,10]);
   expect(result.entries[0]).toMatchObject({timestamp:'2026-12-31T16:00:00',metadata:{destinationPort:443,size:0,direction:'SEND',pid:100}});
   expect(result.entries[1].metadata).toMatchObject({sourcePort:null,destinationPort:null,protocol:'ICMP',size:84});
   expect(result.reportAnalysis?.errorCount).toBe(0);
   expect(reportDetails(result)).toContainEqual({label:'Registros Windows Firewall',value:4});
   const adapter=getEditorAdapter('windows-firewall');
   expect(await scanMatches(file,{problem:null,text:'',filters:{wfAction:'drop'}},adapter,undefined,7)).toEqual([6]);
   expect(await scanMatches(file,{problem:null,text:'',filters:{wfPort:'443'}},adapter,undefined,7)).toEqual([5,10]);
 });
 it('rejects invalid date, ambiguous schema and rows following it',()=>{
   const parser=logParsers.find(p=>p.format==='windows-firewall');
   expect(parser?.parseText?.([...header,allow.replace('12-31','02-31'),'#Fields: '+fields+' date',allow].join('\n'))).toMatchObject({entries:[],issues:[{lineNumber:5},{lineNumber:6},{lineNumber:7}]});
 });
});
