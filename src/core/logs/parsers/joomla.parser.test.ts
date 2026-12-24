import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { iisSample } from './fixtures/iisW3cFixture';
import { joomlaSample } from './fixtures/joomlaFixture';
import { joomlaParser } from './joomla.parser';

describe('Joomla FormattedtextLogger', () => {
  it('requires Joomla software and valid declared columns, distinct from IIS', () => {
    expect(detectLogFormat('\uFEFF' + joomlaSample).format).toBe('joomla');
    expect(detectLogFormat(iisSample).format).toBe('iis-w3c');
    expect(detectLogFormat(joomlaSample.replace('Joomla!', 'Other')).format).toBe('unknown');
    expect(detectLogFormat(joomlaSample.split('\n').slice(5).join('\n')).format).toBe('unknown');
  });

  it('tracks changing headers, validates time, preserves message tabs and physical lines', () => {
    const result = joomlaParser.parseText!('\uFEFF' + joomlaSample.replaceAll('\n', '\r\n'));
    expect(result.entries.map(entry => entry.lineNumber)).toEqual([6, 7, 9, 10]);
    expect(result.entries[0]).toMatchObject({ timestamp: '2026-12-24T09:00:00.000Z', level: 'INFO', metadata: { clientIP: '192.0.2.10', category: 'demo' } });
    expect(result.entries[1]).toMatchObject({ message: 'Synthetic failure\twith tab', metadata: { clientIP: null } });
    expect(result.entries[3]).toMatchObject({ timestamp: '2026-12-24T09:00:03.000Z', level: 'ALERT', metadata: { clientIP: null, category: 'demo-case' } });
    expect(result.issues.map(issue => issue.lineNumber)).toEqual([11]);
    expect(joomlaParser.parseLine(result.entries[0].raw, 1)).toBeNull();
  });

  it('does not reinterpret records after invalid layout or foreign software, nor invent multiline boundaries', () => {
    const result = joomlaParser.parseText!(joomlaSample + '\ncontinuation without framing\n#Fields: priority priority message\nERROR\tfoo\n#Software: IIS\n#Fields: datetime priority message\n2026-12-24T09:00:03Z\tERROR\tforeign');
    expect(result.entries).toHaveLength(4);
    expect(result.issues.map(issue => issue.lineNumber)).toEqual([11, 12, 13, 14, 16, 17]);
  });
});
