import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseFortigateTrafficLine, FORTIGATE_TRAFFIC_FORMAT } from './fortigateTraffic.parser';

const base = 'date=2026-03-01 time=14:30:01 tz="+0100" logid="0000000013" type="traffic" subtype="forward" level="notice" vd="root" srcip=192.0.2.3 dstip=2001:db8::5 proto=6 policyid=0 action="close" service="HTTPS"';
describe('FortiOS native traffic', () => {
  it('recognises typed traffic only, with quoted values', () => {
    const row = parseFortigateTrafficLine(base + ' policyname="Internet \\"office\\"" srcintf="LAN partner" dstport=443 sentbyte=18446744073709551615 rcvdbyte=0 duration=3', 7);
    expect(row).toMatchObject({ format: FORTIGATE_TRAFFIC_FORMAT, lineNumber: 7, timestamp: '2026-03-01T13:30:01.000Z',
      metadata: { policy: 'root · 0 · Internet "office"', policyId: '0', srcintf: 'LAN partner', action: 'close', category: 'allowed', dstport: 443, sentBytes: '18446744073709551615', receivedBytes: '0', duration: 3 } });
    expect(parseFortigateTrafficLine(base.replace('type="traffic"','type="utm"'),1)).toBeNull();
    expect(parseFortigateTrafficLine('msg="type=traffic logid=0000000013" subtype=forward',1)).toBeNull();
    expect(detectLogFormat(base).format).toBe(FORTIGATE_TRAFFIC_FORMAT);
  });
  it('keeps nanoseconds exactly with milliseconds projected to UTC', () => {
    const row = parseFortigateTrafficLine(base + ' eventtime=1772371801123456789', 10)!;
    expect(row.metadata.eventtime).toBe('1772371801123456789');
    expect(row.timestamp).toBe(new Date(Number(1772371801123456789n / 1000000n)).toISOString());
    expect(row.metadata.timeSource).toBe('eventtime');
    const without = base.replace(' tz="+0100"','');
    expect(parseFortigateTrafficLine(without,1)?.timestamp).toBe('2026-03-01T14:30:01');
    expect(parseFortigateTrafficLine(without,1)?.metadata.absoluteTime).toBe(false);
    expect(parseFortigateTrafficLine(base.replace('2026-03-01','2026-02-31'),1)?.timestamp).toBeNull();
    expect(parseFortigateTrafficLine(base.replace('+0100','+2560'),1)?.timestamp).toBeNull();
  });
  it('does not equate close, reset, timeout or UTM verdict with deny', () => {
    for (const [action,category] of [['deny','denied'],['accept','allowed'],['close','allowed'],['timeout','allowed'],['client-rst','terminated'],['server-rst','terminated'],['ip-conn','failed'],['dns','failed'],['start','started'],['other','unknown']]) {
      expect(parseFortigateTrafficLine(base.replace('action="close"', 'action="'+action+'"')+' utmaction="block"',1)?.metadata.category).toBe(category);
    }
    const row = parseFortigateTrafficLine(base.replace(' action="close"','')+' sentbyte=18446744073709551616 rcvdbyte=-1 duration=NaN dstport=65536',1)!;
    expect(row.metadata).toMatchObject({category:'unknown',sentBytes:null,receivedBytes:null,duration:null,dstport:null});
  });
  it('bounds records and rejects malformed/duplicate key values; preserves physical records', () => {
    expect(parseFortigateTrafficLine(base+' action="deny"',1)).toBeNull();
    expect(parseFortigateTrafficLine(base+' msg="broken',1)).toBeNull();
    expect(parseFortigateTrafficLine(base+' msg="ok"junk',1)).toBeNull();
    expect(parseFortigateTrafficLine(base+' x='+ 'a'.repeat(65536),1)).toBeNull();
    expect(parseFortigateTrafficLine(base+' '+Array.from({length:270},(_,i)=>'x'+i+'=1').join(' '),1)).toBeNull();
    const prefix = '<189>1 2026-03-01T13:30:01Z host FortiGate - - - ';
    expect(detectLogFormat(prefix + base).format).toBe(FORTIGATE_TRAFFIC_FORMAT);
    expect(parseFortigateTrafficLine('<189>'+base,2)?.raw).toBe('<189>'+base);
  });
});
