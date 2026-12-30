import { describe, expect, it } from 'vitest';
import { parseSuricataEveLine } from './suricataEve.parser';
import { detectLogFormat } from '../detection/detectLogFormat';
import { eveAlert, eveFlow, eveSample } from './fixtures/suricataEveFixture';

describe('Suricata native EVE NDJSON', () => {
  it('preserves explicit rule action, separate verdict and exact source line / uint64 flow ID', () => {
    const raw = eveAlert.replace('123456789','18446744073709551615');
    expect(parseSuricataEveLine(raw, 17)).toMatchObject({
      format:'suricata-eve-json', lineNumber:17, raw, timestamp:'2026-01-03T08:12:10.123Z',
      metadata:{eventType:'alert', flowId:'18446744073709551615', severity:1, signatureId:9000001,
        signature:'Synthetic suspicious TLS connection', category:'Synthetic policy', action:'allowed', verdict:'drop',
        srcIp:'192.0.2.10',destIp:'198.51.100.40',srcPort:45000,destPort:443,protocol:'TCP'},
    });
    expect(parseSuricataEveLine(raw.replace('18446744073709551615','18446744073709551614'), 18)?.metadata.flowId).toBe('18446744073709551614');
  });

  it('does not round IDs or accidentally read nested/string flow IDs', () => {
    const raw = eveAlert.replace('123456789','9007199254740993');
    const nested = raw.replace('"flow_id":9007199254740993,','"metadata":{"flow_id":5},"flow_id":9007199254740993,');
    expect(parseSuricataEveLine(nested,1)?.metadata.flowId).toBe('9007199254740993');
    expect(parseSuricataEveLine(raw.replace('9007199254740993','18446744073709551616'),1)?.metadata.flowId).toBeUndefined();
    const duplicated = raw.replace('"flow_id":9007199254740993,','"flow_id":1,"flow_id":9007199254740993,');
    expect(parseSuricataEveLine(duplicated,1)?.metadata.flowId).toBeUndefined();
  });

  it('keeps observations separate from alerts even when HTTP status is 500', () => {
    const flow = parseSuricataEveLine(eveFlow, 2)!;
    expect(flow.metadata).toMatchObject({ eventType:'flow', flowId:'123456789', bytesToServer:160, bytesToClient:800 });
    expect(flow.metadata.action).toBeUndefined();
    expect(flow.metadata.severity).toBeUndefined();
    expect(flow.level).toBe('EVE registro');
    const obj = JSON.parse(eveFlow);
    obj.event_type = 'http'; obj.http = { status:500 };
    expect(parseSuricataEveLine(JSON.stringify(obj), 3)?.level).toBe('EVE registro');
  });

  it('uses no inferred severity/action on malformed optional fields', () => {
    const obj = JSON.parse(eveAlert);
    obj.alert = { signature:'synthetic', action:'maybe', severity:'1', signature_id:-1 };
    const entry = parseSuricataEveLine(JSON.stringify(obj), 1)!;
    expect(entry.metadata.severity).toBeUndefined();
    expect(entry.metadata.action).toBeUndefined();
    expect(entry.metadata.signatureId).toBeUndefined();
  });

  it('recognizes IPv6, validates timestamps and supports a stats-only EVE export', () => {
    expect(parseSuricataEveLine(eveAlert.replace('192.0.2.10','2001:db8::1'),1)?.metadata.srcIp).toBe('2001:db8::1');
    expect(parseSuricataEveLine(eveAlert.replace('2026-01-03','2026-02-31'),1)).toBeNull();
    expect(parseSuricataEveLine(eveAlert.replace('+0100',''),1)).toBeNull();
    const stats = JSON.stringify({timestamp:'2026-01-03T10:00:00Z',event_type:'stats',stats:{uptime:10,capture:{kernel_packets:7}}});
    expect(detectLogFormat(stats).format).toBe('suricata-eve-json');
    expect(parseSuricataEveLine(stats, 1)?.metadata.eventType).toBe('stats');
  });

  it('rejects generic JSON, wrong tuple, nested fake alert, arrays, and invalid syntax', () => {
    for(const text of ['{"timestamp":"2026-01-03T10:00:00Z","event_type":"alert","message":"hi"}',
      '{"timestamp":"2026-01-03T10:00:00Z","event_type":"http","src_ip":"bad","dest_ip":"x","proto":"TCP","http":{}}',
      '{"timestamp":"2026-01-03T10:00:00Z","event_type":"stats","stats":{"value":5}}',
      '[]','{"event_type":','not json']) expect(parseSuricataEveLine(text, 1)).toBeNull();
    expect(detectLogFormat(eveSample).format).toBe('suricata-eve-json');
    const docker=JSON.stringify({log:'a',stream:'stdout',time:'2026-01-03T10:00:00Z'});
    expect(detectLogFormat(docker).format).toBe('docker-json-file');
    expect(detectLogFormat(eveSample+'\n'+docker).format).toBe('unknown');
    expect(detectLogFormat('').format).toBe('unknown');
  });
});
