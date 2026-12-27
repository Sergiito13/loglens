import { describe, expect, it } from 'vitest';
import { cloudTrailParser } from './cloudTrail.parser';
import { detectCloudTrail } from './cloudTrailSyntax';
import { detectLogFormat } from '../detection/detectLogFormat';

export const event = {
  eventVersion: '1.09', eventID: 'fixture-id', eventSource: 'example.amazonaws.com',
  eventName: 'DescribeExample', awsRegion: 'example-region-1', eventTime: '2026-12-27T10:00:00Z',
  userIdentity: { type: 'IAMUser', principalId: 'private-fixture' },
};
describe('CloudTrail native document', () => {
  it('handles escaped braces, CRLF and BOM and keeps exact physical spans', () => {
    const raw = '\uFEFF' + JSON.stringify({ Records: [{ ...event, requestParameters: { text: 'a ",} Records [' } }, false, { ...event, errorCode: 'FixtureError' }] }, null, 2).replaceAll('\n', '\r\n');
    const result = cloudTrailParser.parseText!(raw);
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0]).toMatchObject({ lineNumber: 3, level: 'AUDIT', timestamp: '2026-12-27T10:00:00.000Z', metadata: { recordNumber: 1, identityType: 'IAMUser' } });
    expect(result.entries[1]).toMatchObject({ level: 'ERROR', metadata: { recordNumber: 3, errorCode: 'FixtureError' } });
    expect(result.issues).toHaveLength(1);
    expect(result.totalNonEmptyLines).toBe(raw.split('\r\n').length);
    expect(JSON.parse(result.entries[0].raw).eventID).toBe('fixture-id');
    expect(JSON.stringify(result.entries[0].metadata)).not.toContain('private-fixture');
  });
  it('does not infer errors from an error message or identity type', () => {
    const result = cloudTrailParser.parseText!(JSON.stringify({ Records: [{ ...event, errorMessage: 'fixture error', responseElements: null }] }));
    expect(result.entries[0].level).toBe('AUDIT');
    expect(result.entries[0].message).not.toContain('fixture error');
  });
  it('detects native Records only, including compact truncated prefixes', () => {
    const full = JSON.stringify({ Records: [event, ...Array(400).fill(event)] });
    expect(detectLogFormat(full).format).toBe('aws-cloudtrail');
    expect(detectCloudTrail(full.slice(0, 500), true)).toBe(true);
    expect(detectLogFormat(JSON.stringify(event)).format).not.toBe('aws-cloudtrail');
    expect(detectLogFormat(JSON.stringify({ Records: [{ eventName: 'Example' }] })).format).not.toBe('aws-cloudtrail');
    expect(detectCloudTrail('{"Records":[]}', false)).toBe(false);
  });
  it('rejects duplicate Records, invalid UTC dates and incomplete documents', () => {
    const raw = JSON.stringify(event);
    expect(() => cloudTrailParser.parseText!('{"Records":[' + raw + '],"Records":[' + raw + ']}')).toThrow('única');
    expect(detectCloudTrail(JSON.stringify({ Records: [{ ...event, eventTime: '2026-02-31T01:00:00Z' }] }), false)).toBe(false);
    expect(() => cloudTrailParser.parseText!('{"Records":[' + raw)).toThrow('JSON completo');
  });
});

