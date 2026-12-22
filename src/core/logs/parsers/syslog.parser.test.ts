import { describe, expect, it } from 'vitest';
import { parseSyslogLine, SYSLOG_LEVELS } from './syslog.parser';

describe('Syslog parser', () => {
  it.each(Array.from({ length: 8 }, (_, code) => code))('decodes severity %d', code => {
    const row = parseSyslogLine('<' + (16 * 8 + code) + '>1 2026-12-22T13:34:56Z demo service 42 EVT - message', 99);
    expect(row).toMatchObject({ lineNumber: 99, level: SYSLOG_LEVELS[code], metadata: {
      priority: 128 + code, severity: code, facility: 16, facilityName: 'local0', host: 'demo', app: 'service',
    } });
  });
  it('does not infer severity from arbitrary message words', () => {
    const raw = 'Dec 22 13:34:56 demo service[42]: error happened';
    expect(parseSyslogLine(raw, 4)).toMatchObject({ raw, lineNumber: 4, timestamp: null, level: 'UNKNOWN',
      metadata: { priority: null, facility: null, facilityName: null, severity: null, procId: '42' } });
    expect(parseSyslogLine('<191>1 - - - - - -', 1)?.metadata.facilityName).toBe('local7');
    expect(parseSyslogLine('not a log', 1)).toBeNull();
  });
});
