import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from './parseLogText';
import { parsePfsenseFilterlogLine, PFSENSE_FILTERLOG_FORMAT } from './pfsenseFilterlog.parser';

export const tcp = '12,,,1700000012,em0,match,block,in,4,0x0,,49,776,0,DF,6,tcp,60,198.51.100.10,192.0.2.5,49200,443,0,S,1,,64240,,mss';
export const udp6 = '5,0,,1700000005,igb1,match,pass,out,6,0x00,0x00000,64,udp,17,88,2001:db8::1,2001:db8:2::53,53000,53,40';
export const icmp = '5,,,1700000005,em0,match,reject,in,4,0x0,,64,1,0,none,1,icmp,84,192.0.2.1,198.51.100.2,request,438,2';
export const rfc5424 = '<134>1 2026-12-29T10:01:00+01:00 gw.example filterlog 99 - - ' + tcp;
export const rfc3164 = 'Dec 29 10:01:01 gw.example filterlog[99]: ' + udp6;
const hostless = '<134>Dec 29 10:01:01 filterlog: ' + tcp;
describe('pfSense filterlog', () => {
  it('uses native IPv4/IPv6 offsets, explicit action, physical line and UTC only for explicit offset', () => {
    expect(parsePfsenseFilterlogLine(rfc5424,7)).toMatchObject({lineNumber:7,raw:rfc5424,format:PFSENSE_FILTERLOG_FORMAT,
      timestamp:'2026-12-29T09:01:00.000Z',level:'block',metadata:{host:'gw.example',tracker:'1700000012',rule:'12',
      iface:'em0',direction:'in',ipVersion:4,protocolId:6,source:'198.51.100.10',destination:'192.0.2.5',
      length:60,sourcePort:49200,destinationPort:443,payloadLength:0,tcpFlags:'S',variant:'RFC5424'}});
    expect(parsePfsenseFilterlogLine(rfc3164,8)).toMatchObject({timestamp:null,level:'pass',
      metadata:{ipVersion:6,protocolId:17,protocol:'udp',source:'2001:db8::1',destination:'2001:db8:2::53',sourcePort:53000,destinationPort:53,sourceTime:'Dec 29 10:01:01',variant:'RFC3164'}});
    expect(parsePfsenseFilterlogLine(hostless,9)).toMatchObject({timestamp:null,metadata:{host:null,variant:'RFC3164'}});
  });
  it('supports bare records, ICMP and missing transport data without fictitious ports', () => {
    expect(parsePfsenseFilterlogLine(icmp,1)).toMatchObject({level:'reject',metadata:{icmpType:'request',sourcePort:null,destinationPort:null}});
    expect(parsePfsenseFilterlogLine('filterlog: '+tcp.split(',').slice(0,20).join(','),1)).toMatchObject({metadata:{sourcePort:null,destinationPort:null,payloadLength:null}});
    expect(parsePfsenseFilterlogLine(tcp.replace(',block,',',unkn(2),'),1)).toMatchObject({level:'unknown',metadata:{nativeAction:'unkn(2)'}});
  });
  it('distinguishes ICMPv6 and port zero, accepts a documented transport-less IP record', () => {
    const icmp6='5,,,1700000005,igb1,match,pass,in,6,0x00,0x00000,64,ipv6-icmp,58,80,2001:db8::1,2001:db8::2,request,10,1';
    expect(parsePfsenseFilterlogLine(icmp6,2)).toMatchObject({metadata:{ipVersion:6,protocolId:58,icmpType:'request',destinationPort:null}});
    expect(parsePfsenseFilterlogLine(udp6.replace(',53000,53,',',0,0,'),2)).toMatchObject({metadata:{sourcePort:0,destinationPort:0}});
    expect(parsePfsenseFilterlogLine('12,,,1700000012,em0,match,block,in,4,0x0,,49,776,8,MF,6,tcp,60,198.51.100.10,192.0.2.5',3)).toMatchObject({metadata:{sourcePort:null,destinationPort:null}});
  });
  it.each([
    tcp.replace('198.51.100.10','198.51.100.999'), udp6.replace('2001:db8::1','2001:::1'),
    tcp.replace(',443,',',65536,'), tcp.replace(',block,',',allow,'), tcp.replace(',4,',',7,'),
    tcp.replace(',6,tcp,',',17,tcp,'), tcp.slice(0,tcp.indexOf(',49200,')+6), 'any ordinary access log', rfc5424.replace(' filterlog ',' sshd '),
  ])('rejects invalid or unrelated input: %s', raw=>expect(parsePfsenseFilterlogLine(raw,1)).toBeNull());
  it('detects native packet logs and excludes them from generic Syslog without stealing unrelated logs', () => {
    for(const raw of [rfc5424,rfc3164,hostless,tcp,'filterlog: '+icmp]) expect(detectLogFormat(raw).format).toBe(PFSENSE_FILTERLOG_FORMAT);
    const ordinary='Dec 29 10:00:00 gw.example filterlog: restarted';
    expect(detectLogFormat(ordinary).format).toBe('syslog');
    expect(detectLogFormat([rfc5424,rfc3164,ordinary].join('\n')).format).toBe('unknown');
    expect(detectLogFormat([rfc5424,rfc3164,rfc5424.replace(',443,',',999999,')].join('\n')).format).toBe(PFSENSE_FILTERLOG_FORMAT);
    expect(detectLogFormat([rfc5424,rfc3164,'Dec 29 10:01:01 gw.example filterlog: 12,,,1700000012'].join('\n')).format).toBe(PFSENSE_FILTERLOG_FORMAT);
    const parsed=parseLogText([tcp,'',udp6,'bad'].join('\r\n'),PFSENSE_FILTERLOG_FORMAT);
    expect(parsed.entries.map(e=>e.lineNumber)).toEqual([1,3]); expect(parsed.issues[0]?.lineNumber).toBe(4);
  });
});
