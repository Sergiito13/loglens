import { describe,expect,it } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { reportDetails } from '../core/logs/report/reportData';
import { Fail2banAggregator } from '../core/logs/analysis/fail2banSummary';
import { parseFail2banLine } from '../core/logs/parsers/fail2ban.parser';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
const prefix='2026-12-31 16:00:00,123 fail2ban.';
const text=[prefix+'filter [123]: INFO [sshd] Found 192.0.2.1 - 2026-12-31 16:00:00',prefix+'actions [123]: NOTICE [sshd] Ban 192.0.2.1',prefix+'actions [123]: NOTICE [sshd] Unban 192.0.2.1','invalid record','',prefix+'actions [123]: NOTICE [recidive] Restore Ban 2001:db8::1',prefix+'server [123]: ERROR Diagnostic error'].join('\r\n');
describe('Fail2ban native integration',()=>{
 it('detects native file, preserves source lines, counts observations and filters exactly',async()=>{
  const file=new File(['\uFEFF',text],'fail2ban.log');const lines:number[]=[];
  expect(detectLogFormat(text).format).toBe('fail2ban');
  expect(detectLogFormat('Dec 31 16:00:00 host sshd[112]: Failed password').format).not.toBe('fail2ban');
  const result=await processLogFile(file,{maxStoredEntries:1,chunkSizeBytes:7},line=>lines.push(line));
  expect(result).toMatchObject({format:'fail2ban',parsedLines:5,invalidLines:1,fail2ban:{records:5,categories:{found:1,ban:1,unban:1,restore:1,other:1}}});
  expect(result.fail2ban?.rankings.jail[0]).toMatchObject({name:'sshd',count:3,events:{found:1,ban:1,unban:1}});
  expect(result.temporal).toBeUndefined();expect(result.reportAnalysis?.errorCount).toBe(1);
  expect(lines).toEqual([1,2,3,6,7]);
  expect(reportDetails(result)).toContainEqual({label:'Registros Found (coincidencias)',value:1});
  const adapter=getEditorAdapter('fail2ban');
  expect(await scanMatches(file,{problem:null,text:'',filters:{fail2banCategory:'ban'}},adapter,undefined,7)).toEqual([2]);
  expect(await scanMatches(file,{problem:null,text:'',filters:{fail2banJail:'sshd'}},adapter,undefined,7)).toEqual([1,2,3]);
  expect(await scanMatches(file,{problem:null,text:'',filters:{fail2banSubject:'2001:db8::1'}},adapter,undefined,7)).toEqual([6]);
 });
 it('bounds rankings while counters retain observations',()=>{
  const a=new Fail2banAggregator();
  for(let i=0;i<600;i++){
   a.add(parseFail2banLine(prefix+'actions [123]: NOTICE [sshd] Ban id-'+i,i+1)!);
  }
  expect(a.result()).toMatchObject({records:600,categories:{ban:600},omitted:{subject:88}});
  expect(a.result().rankings.subject).toHaveLength(8);
  expect(a.result().recent[0].line).toBe(600);
 });
});