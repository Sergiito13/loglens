import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { collectReportData } from '../report/collectReportData';
import { prepareHtmlReport } from '../report/reportHtml';
import { prepareReportCsv } from '../report/reportCsv';
import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseOpenSshLine } from './openssh.parser';
import { processLogFile } from '../processing/processLogFile';
import { prepareExport } from '../../export/anonymize';
import { reportDetails } from '../report/reportData';
const logs=[
 'Jan  1 08:15:00 secret-host sshd[42]: Accepted publickey for alice from 192.0.2.1 port 54321 ssh2: ED25519 SHA256:secret',
 '2027-01-01T09:15:01.123456+01:00 secret-host sshd-session[43]: Failed password for invalid user bob from 2001:db8::1 port 1234 ssh2',
 '<13>1 2027-01-01T08:15:02Z secret-host sshd 44 - - Invalid user bob from 192.0.2.1 port 1234',
 'Jan  1 08:15:03 secret-host sshd[45]: Connection closed by authenticating user alice 192.0.2.1 port 1234 [preauth]',
 '2027-01-01T08:15:04 secret-host sshd[46]: Partial keyboard-interactive/pam for alice from 192.0.2.1 port 1234 ssh2',
 'Jan  1 08:15:05 secret-host sshd[47]: Postponed publickey for alice from 192.0.2.1 port 1234 ssh2',
];
describe('OpenSSH observed authentication records',()=>{
 it('parses exact daemon-tagged events, IPv6 and literal times',()=>{
  expect(detectLogFormat(logs.join('\n')).format).toBe('openssh');
  expect(parseOpenSshLine(logs[0],1)).toMatchObject({timestamp:null,metadata:{event:'accepted',sourceTime:'Jan  1 08:15:00',method:'publickey',user:'alice',source:'192.0.2.1',sourcePort:54321,ipVersion:4}});
  expect(parseOpenSshLine(logs[1],2)).toMatchObject({timestamp:'2027-01-01T08:15:01.123Z',metadata:{event:'failed',invalidUser:true,ipVersion:6}});
  expect(parseOpenSshLine(logs[2],3)?.metadata.event).toBe('invalid');
  expect(parseOpenSshLine(logs[3],4)?.metadata.preauth).toBe(true);
  expect(parseOpenSshLine(logs[4],5)?.timestamp).toBeNull();
 });
 it('does not recognize other daemons, malformed addresses or generic sshd messages',()=>{
  const other=logs[0].replace('sshd[42]','other[42]');
  expect(detectLogFormat(other).format).toBe('syslog');
  expect(detectLogFormat(logs[0]+'\n'+other).format).toBe('unknown');
  expect(parseOpenSshLine(logs[0].replace('192.0.2.1','192.0.2.999'),1)).toBeNull();
  expect(parseOpenSshLine(logs[0].replace('54321','65536'),1)).toBeNull();
  expect(detectLogFormat('Jan  1 08:15:00 server sshd[1]: Session closed').format).toBe('syslog');
 });
 it('aggregates distinct observations, does not expose identity in report details',async()=>{
  const result=await processLogFile(new Blob([logs.join('\n')]));
  expect(result.openssh).toMatchObject({records:6,events:{accepted:1,failed:1,invalid:1,closed:1,partial:1,postponed:1},preauth:1,v4:5,v6:1,undated:4});
  expect(JSON.stringify(reportDetails(result))).not.toMatch(/secret-host|alice|192\.0\.2\.1/);
 });
 it('anonymization projects fixed numeric and event fields, including malformed records',async()=>{
  const source={kind:'rows' as const,format:'openssh',rows:[...logs,'private secret-user command'].map((text,index)=>({number:index+1,text}))};
  const result=await prepareExport(source);
  expect(result.text).not.toMatch(/secret|alice|bob|192\.0\.2\.1|2001:db8/);
  expect(result.text).toContain('"event":"accepted"');
  expect(result.text).toContain('[Registro no interpretado omitido]');
 });

 it('preserves explicit preauth on authentication and invalid-user records, without claiming a successful session',()=>{
  const failed=logs[1]+' [preauth]';
  expect(parseOpenSshLine(failed,1)?.metadata).toMatchObject({event:'failed',preauth:true});
  expect(parseOpenSshLine(logs[2]+' [preauth]',3)?.metadata).toMatchObject({event:'invalid',preauth:true});
  expect(parseOpenSshLine(logs[0],1)?.metadata.preauth).toBe(false);
  expect(parseOpenSshLine(logs[3].replace('authenticating user alice ','').replace(' [preauth]',''),4)?.metadata).toMatchObject({event:'closed',user:null,preauth:false});
 });
 it('filters physical lines and omits malformed records from the parsed stream',async()=>{
  const file=new Blob([logs[0]+'\n\n'+logs[1]+'\n'+logs[1].replace('1234','99999')+'\n'+logs[2]]);
  const adapter=getEditorAdapter('openssh');
  const query={problem:null,text:'',filters:{sshSource:'2001:db8::1'}};
  expect(await scanMatches(file,query,adapter)).toEqual([3]);
  expect(await scanMatches(file,{...query,filters:{sshEvent:'invalid-line'}},adapter)).toEqual([4]);
  expect(await scanMatches(file,{...query,filters:{sshEvent:'invalid'}},adapter)).toEqual([5]);
 });
 it('real report paths do not add identities, key data or unparsed text to anonymous reports',async()=>{
  const file=new File([logs.join('\n')],'secret-file.log');
  const result=await processLogFile(file);
  const data=await collectReportData(file,result);
  const withContext={...data,context:[{line:1,text:logs[0],truncated:false}]};
  const markdown=(await prepareExport({kind:'report',data:withContext})).text;
  const html=prepareHtmlReport(data,true).html;
  const csv=prepareReportCsv(data,'details',true).text;
  const projected=(await prepareExport({kind:'file',file,format:'openssh'})).text;
  for(const output of [markdown,html,csv,projected]){
   expect(output).not.toMatch(/secret-host|secret-file|alice|bob|192\.0\.2\.1|2001:db8|SHA256:secret/);
  }
  expect(markdown).toContain('Registros OpenSSH');
  expect(html).toContain('Registros OpenSSH');
  expect(csv).toContain('Registros OpenSSH');
  expect(await file.text()).toContain('SHA256:secret');
 });});