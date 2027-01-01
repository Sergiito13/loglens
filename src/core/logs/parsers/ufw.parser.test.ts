import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from './parseLogText';
import { processLogFile } from '../processing/processLogFile';
import { reportDetails } from '../report/reportData';
const format = 'ufw';
const ipv4 = 'IN=eth0 OUT= MAC=00:11:22:33:44:55:66:77:88:99:aa:bb:08:00 SRC=192.0.2.1 DST=198.51.100.2 LEN=60 TOS=0x00 PREC=0x00 TTL=64 ID=1 DF PROTO=TCP SPT=54321 DPT=22 WINDOW=64240 SYN';
const ipv6 = 'IN= OUT=eth1 SRC=2001:db8::1 DST=2001:db8::2 LEN=72 TC=0 HOPLIMIT=64 FLOWLBL=0 PROTO=UDP SPT=1234 DPT=53 LEN=32';
const logs = [
  'Jan  1 08:15:00 server kernel: [ 123.000000] [UFW BLOCK] '+ipv4,
  '2027-01-01T09:15:01.123456+01:00 server kernel: [UFW ALLOW] '+ipv6,
  '<13>1 2027-01-01T08:15:02Z server kernel - - - [UFW AUDIT] '+ipv4,
  '[UFW LIMIT BLOCK] '+ipv4,
  '2027-01-01T08:15:04 server kernel: [UFW BLOCK] '+ipv4.replace('PROTO=TCP SPT=54321 DPT=22 WINDOW=64240 SYN','PROTO=ICMP TYPE=8 CODE=0'),
];
describe('UFW kernel packet records', () => {
  it('detects native UFW and preserves explicit offsets and literal non-UTC dates', () => {
    expect(detectLogFormat(logs.join('\n')).format).toBe(format);
    const parsed=parseLogText(logs.join('\n'),format);
    expect(parsed.entries).toHaveLength(5);
    expect(parsed.entries[0]).toMatchObject({timestamp:null,metadata:{sourceTime:'Jan  1 08:15:00',action:'block',source:'192.0.2.1',destination:'198.51.100.2',destinationPort:22,inInterface:'eth0',outInterface:null,ipVersion:4}});
    expect(parsed.entries[1]).toMatchObject({timestamp:'2027-01-01T08:15:01.123Z',metadata:{action:'allow',ipVersion:6,destinationPort:53,length:72,outInterface:'eth1'}});
    expect(parsed.entries[2]?.metadata.action).toBe('audit');
    expect(parsed.entries[3]?.metadata.action).toBe('block');
    expect(parsed.entries[4]).toMatchObject({timestamp:null,metadata:{sourceTime:'2027-01-01T08:15:04',destinationPort:null,protocol:'ICMP'}});
  });
  it('keeps the native AUDIT INVALID prefix neutral without assigning a block verdict', () => {
    const line=logs[2].replace('[UFW AUDIT]','[UFW AUDIT INVALID]');
    expect(detectLogFormat(line).format).toBe(format);
    expect(parseLogText(line,format).entries[0]).toMatchObject({metadata:{action:'audit',nativeAction:'AUDIT INVALID'}});
  });
  it('rejects spoofed app messages and unlabelled generic kernel packet logging', () => {
    const other='Jan  1 08:15:00 server sshd: [UFW BLOCK] '+ipv4;
    const kernel='Jan  1 08:15:00 server kernel: '+ipv4;
    expect(detectLogFormat(other).format).toBe('syslog');
    expect(detectLogFormat(kernel).format).toBe('syslog');
    expect(detectLogFormat('Jan  1 08:15:00 server kernel: [UFW BLOCK] documentation example').format).toBe('syslog');
    expect(detectLogFormat('[UFW BLOCK] documentation example '+ipv4).format).toBe('unknown');
    expect(detectLogFormat(logs[0]+'\n'+other).format).toBe('unknown');
    expect(parseLogText(other,format).entries).toHaveLength(0);
  });
  it('rejects malformed or contradictory fields without inventing addresses or ports', () => {
    const malformed=[logs[0].replace('192.0.2.1','192.0.2.999'),logs[1].replace('2001:db8::1','2001:::1'),logs[0].replace('DPT=22','DPT=65536'),logs[0]+' SRC=203.0.113.1',logs[0].replace('DST=198.51.100.2','DST=2001:db8::2')];
    expect(parseLogText(malformed.join('\n'),format).issues).toHaveLength(5);
    expect(detectLogFormat([...logs,malformed[0]].join('\n')).format).toBe(format);
  });
  it('aggregates observed packets including neutral audit and omits identifying data in report',async()=>{
    const result=await processLogFile(new Blob([logs.join('\n')]));
    expect(result.parsedLines).toBe(5);
    expect(result.ufw).toMatchObject({records:5,actions:{block:3,allow:1,audit:1},v4:4,v6:1,undated:3,protocol:{rows:[{name:'TCP',count:3},{name:'UDP',count:1},{name:'ICMP',count:1}]}});
    const details=JSON.stringify(reportDetails(result));
    expect(details).toContain('UFW');
    expect(details).not.toContain('192.0.2.1');
  });
});
