import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { haproxyRows } from './fixtures/haproxyHttpFixture';
import { parseHaproxyHttpLine } from './haproxyHttp.parser';

describe('HAProxy native HTTP log', () => {
  it('parses payload and syslog envelopes, source wall clock, exact line and phase timings', () => {
    const rows = haproxyRows.map((raw, index) => parseHaproxyHttpLine(raw, index + 10)!);
    expect(rows[0]).toMatchObject({ format: 'haproxy-http', lineNumber: 10, level: 'access',
      message: 'GET /home', timestamp: '2026-12-26T10:00:00.001', raw: haproxyRows[0],
      metadata: { frontend: 'public~', backend: 'web', server: 'srv1', status: 200, activeMs: 8,
        queueMs: 1, connectMs: 2, responseMs: 5, termination: '----' } });
    expect(rows[1].metadata).toMatchObject({ status: 503, retries: 1, redispatched: true, serverQueue: 2, backendQueue: 3 });
    expect(rows[2].metadata).toMatchObject({ client: '2001:db8::1', syslogTimestamp: '2026-12-26T10:00:02.020Z',
      server: '<NOSRV>', method: null, queueMs: null, connectMs: null, responseMs: null, status: 400 });
    expect(rows[3].metadata).toMatchObject({ activeMs: null, activeLowerBoundMs: 8, bytes: null, bytesLowerBound: 20 });
  });

  it('rejects invalid dates, fields, unrelated TCP records and altered layouts', () => {
    for (const raw of [
      haproxyRows[0].replace('26/Dec', '31/Nov'), haproxyRows[0].replace(':54321', ':65536'),
      haproxyRows[0].replace('0/1/2/5/8', '0/1/2/8'),
      haproxyRows[0].replace('0/1/2/5/8', '0/-2/2/5/8'),
      haproxyRows[0].replace('200 1024', '999 1024'),
      haproxyRows[0].replace('192.0.2.10', '256.0.2.10'),
      haproxyRows[1].replace('haproxy[123]', 'other[123]'),
      haproxyRows[0] + ' custom-field',
      'Dec 26 10:00:01 host haproxy[123]: proxy started',
    ]) expect(parseHaproxyHttpLine(raw, 1), raw).toBeNull();
  });

  it('detects native payload without treating its syslog envelope as a separate format', () => {
    expect(detectLogFormat(haproxyRows.join('\n')).format).toBe('haproxy-http');
    expect(detectLogFormat(haproxyRows[1]).format).toBe('haproxy-http');
    expect(detectLogFormat('Dec 26 10:00:01 host haproxy[123]: proxy started').format).toBe('syslog');
    expect(detectLogFormat(haproxyRows[1] + '\nDec 26 10:00:01 host sshd[123]: hello').format).toBe('unknown');
  });
});
