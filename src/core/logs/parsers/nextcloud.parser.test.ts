import { describe, expect, it } from 'vitest';
import { nextcloudLine } from './fixtures/nextcloudFixture';
import { nextcloudInstant, NEXTCLOUD_LEVELS, parseNextcloudLine } from './nextcloud.parser';

describe('Nextcloud parser', () => {
  it('keeps the physical line, timezone, exception and request identity', () => {
    const raw = nextcloudLine({ url: '/remote.php/dav/?secret=private#anchor' });
    expect(parseNextcloudLine(raw, 7)).toEqual({
      format: 'nextcloud', lineNumber: 7, level: 'ERROR', message: 'File is locked', raw,
      timestamp: '2026-12-20T13:35:10.000Z',
      metadata: {
        reqId: 'DEMO-request-01', sourceTimestamp: '2026-12-20T14:35:10+01:00',
        app: 'webdav', method: 'PUT', path: '/remote.php/dav/', version: '32.0.4.1',
        exceptionClass: 'OCP\\Lock\\LockedException', trace: '#0 /sample/lib/Files.php:42 write',
      },
    });
  });
  it('keeps local/custom times out of the UTC timeline and preserves CLI records', () => {
    const raw = nextcloudLine({ reqId: '--', app: 'no app in context', time: '20 dic 14:35', method: '--', url: '--' });
    expect(parseNextcloudLine(raw, 21)).toMatchObject({
      timestamp: null, metadata: { reqId: null, app: null, method: null, path: null, sourceTimestamp: '20 dic 14:35' },
    });
  });
  it.each(['2026-02-29T10:20:30Z', '2026-12-20T24:00:00Z', '2026-12-20T10:20:30', '2026-12-20T10:20:30+02:99', '2026-12-20T10:20:30-00:00'])(
    'does not invent a valid UTC time for %s', (value) => expect(nextcloudInstant(value)).toBeNull(),
  );
  it('reads all five levels without treating INFO as WARN', () => {
    expect(NEXTCLOUD_LEVELS.map((_, level) => parseNextcloudLine(nextcloudLine({ level }), 1)?.level))
      .toEqual(NEXTCLOUD_LEVELS);
  });
  it('bounds displayed stack frames and leaves arguments in the local original only', () => {
    const raw = nextcloudLine({ exception: {
      Exception: 'RuntimeException', Trace: Array.from({ length: 60 }, () => ({ function: 'load', args: ['TOKEN-demo'] })),
    } });
    const trace = String(parseNextcloudLine(raw, 3)?.metadata.trace);
    expect(trace.split('\n')).toHaveLength(17);
    expect(trace).not.toContain('TOKEN-demo');
  });
});
