import { describe, expect, it } from 'vitest';
import { readSyslog } from './syslogSyntax';

describe('Syslog syntax', () => {
  it('recognizes RFC 5424, including escaped data and multiple elements', () => {
    expect(readSyslog('<165>1 2026-12-22T13:34:56.123456+01:00 host.example app 42 DEMO [meta@32473 value="a\\]b"][other k="x"] mensaje')).toMatchObject({
      variant: 'RFC5424', priority: 165, timestamp: '2026-12-22T12:34:56.123Z', host: 'host.example', app: 'app',
      structuredData: '[meta@32473 value="a\\]b"][other k="x"]', message: 'mensaje',
    });
  });
  it('allows NILVALUE and absent MSG', () => {
    expect(readSyslog('<0>1 - - - - - -')).toMatchObject({ variant: 'RFC5424', priority: 0, timestamp: null, host: null, message: '' });
  });
  it('recognizes BSD and local exports without inventing timestamps or priorities', () => {
    expect(readSyslog('<34>Oct 11 22:14:15 host daemon[17]: demo')).toMatchObject({
      variant: 'RFC3164', priority: 34, app: 'daemon', procId: '17', timestamp: null, message: 'demo',
    });
    expect(readSyslog('Feb  9 10:11:12 host systemd: started')).toMatchObject({ priority: null, sourceTimestamp: 'Feb  9 10:11:12' });
  });
  it.each([
    '<192>1 - h a p m -', '<01>1 - h a p m -', '<13>2 - h a p m -',
    '<15>1 2026-02-31T12:30:00Z h a p m -', '<15>1 2026-01-01T12:30:60Z h a p m -',
    '<15>1 - h a p m [broken', '<15>1 - h a p m [id v="bad]"]', '<15>1 - h a p m -bad',
    'Apr 31 12:34:56 h app: impossible', 'Dec  1 24:34:56 h app: impossible',
    'Dec  1 12:34:56 h generic text', '{"level":"error","message":"demo"}',
  ])('rejects malformed or ambiguous line %s', line => expect(readSyslog(line)).toBeNull());
});
