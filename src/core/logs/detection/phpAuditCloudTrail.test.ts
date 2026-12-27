import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';

const php = '[27-Dec-2026 10:11:12 UTC] PHP Warning: synthetic diagnostic in /demo/fixture.php on line 12';
const audit = 'node=lab-a type=PATH msg=audit(1700000000.123:42): item=0';
const cloud = JSON.stringify({ Records: [{
  eventVersion: '1.09', eventID: 'fixture-id', eventSource: 'example.amazonaws.com',
  eventName: 'DescribeExample', awsRegion: 'example-region-1', eventTime: '2026-12-27T10:00:00Z',
  userIdentity: { type: 'IAMUser' },
}] });

describe('native PHP, Auditd and CloudTrail integration', () => {
  it.each([[php, 'php-error'], [audit, 'linux-auditd'], [cloud, 'aws-cloudtrail']])(
    'detects each format independently', async (text, format) => {
      expect(detectLogFormat(text).format).toBe(format);
      expect((await detectFileFormat(new Blob([text]))).format).toBe(format);
    },
  );
  it('does not silently mix two native text formats', () => {
    expect(detectLogFormat(php + '\n' + audit).format).toBe('unknown');
  });
});
