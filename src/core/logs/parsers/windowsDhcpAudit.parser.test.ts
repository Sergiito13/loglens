import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from './parseLogText';
import { processLogFile } from '../processing/processLogFile';
import { reportDetails } from '../report/reportData';
const format='windows-dhcp-audit';
const header='ID,Date,Time,Description,IP Address,Host Name,MAC Address,User Name, TransactionID, QResult,Probationtime, CorrelationID,Dhcid.';
const rows=['11,04/19/21,00:14:06,Renew,192.0.2.1,pc.example,14ABC52E274B,,1512827778,0,,,','31,04/19/21,00:14:07,"DNS Update Failed, retry",192.0.2.1,pc.example,,,0,6,,,','24,04/19/21,00:15:31,Database Cleanup Begin,,,,,0,6,,,','11,04/05/21,00:14:06,Renew,192.0.2.2,other.example,ABCDEF012345,,0,0,,,'];
const log=['Microsoft DHCP Service Activity Log','Event ID Meaning','11 A lease was renewed.',header,...rows,'bad record'].join('\r\n');
describe('Windows DHCP native audit',()=>{
 it('detects native header and records, not arbitrary CSV or IPv6',()=>{
  expect(detectLogFormat(log).format).toBe(format);
  expect(detectLogFormat(rows.join('\n')).format).not.toBe(format);
  expect(detectLogFormat(log.replace('IP Address','IPv6 Address')).format).not.toBe(format);
 });
 it('parses quoted descriptions with exact physical lines and never guesses time zones or ambiguous dates',()=>{
  const parsed=parseLogText(log,format);
  expect(parsed.entries.map(e=>e.lineNumber)).toEqual([5,6,7,8]);
  expect(parsed.entries[0]).toMatchObject({timestamp:null,metadata:{eventId:'11',sourceTime:'04/19/21 00:14:06',ipAddress:'192.0.2.1',hostName:'pc.example',macAddress:'14ABC52E274B',transactionId:'1512827778'}});
  expect(parsed.entries[1]?.message).toBe('DNS Update Failed, retry');
  expect(parsed.entries[2]?.metadata.ipAddress).toBeNull();
  expect(parsed.entries[3]?.timestamp).toBeNull();
  expect(parsed.issues.map(i=>i.lineNumber)).toEqual([9]);
 });
 it('rejects malformed, truncated and invalid address records',()=>{
  const parsed=parseLogText([header,rows[0].replace('192.0.2.1','192.0.2.999'),rows[0].slice(0,20),rows[0].replace('00:14:06','24:14:06'),rows[0].replace('Renew','"Renew')].join('\n'),format);
  expect(parsed.entries).toHaveLength(0);expect(parsed.issues).toHaveLength(4);
 });
 it('does not borrow a previous schema after a repeated incompatible header',()=>{
  const parsed=parseLogText([header,rows[0],header.replace('IP Address','IPv6 Address'),rows[1],header,rows[2]].join('\n'),format);
  expect(parsed.entries.map(e=>e.lineNumber)).toEqual([2,6]);
  expect(parsed.issues.map(i=>i.lineNumber)).toEqual([3,4]);
 });
 it('retains the literal date and quoted double quote without inferring identity',()=>{
  const row=rows[0].replace('Renew','"Lease ""label"""').replace('04/19/21','29/12/2026');
  const parsed=parseLogText([header,row].join('\n'),format);
  expect(parsed.entries[0]).toMatchObject({timestamp:null,message:'Lease "label"',metadata:{sourceTime:'29/12/2026 00:14:06'}});
 });
 it('aggregates all records and exposes non-identifying report counts',async()=>{
  const result=await processLogFile(new Blob([log]));
  expect(result.parsedLines).toBe(4);expect(result.invalidLines).toBe(1);
  expect(result.windowsDhcpAudit).toMatchObject({records:4,events:{rows:[{name:'11',count:2},{name:'31',count:1},{name:'24',count:1}]}});
  const details=JSON.stringify(reportDetails(result)); expect(details).toContain('DHCP');expect(details).not.toContain('pc.example');
 });
});
