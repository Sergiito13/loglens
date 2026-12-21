import { describe, expect, it } from 'vitest';
import { nextcloudLine } from './fixtures/nextcloudFixture';
import { readNextcloud } from './nextcloudSyntax';

describe('native Nextcloud envelope', () => {
  it('recognizes requests, CLI records and custom date formats', () => {
    expect(readNextcloud('\uFEFF' + nextcloudLine())).toMatchObject({
      app: 'webdav', reqId: 'DEMO-request-01', level: 3, exception: { Exception: 'OCP\\Lock\\LockedException' },
    });
    expect(readNextcloud(nextcloudLine({
      level: 1, method: '--', url: '--', time: '20 Dec 2026, 14:35:10', exception: null,
    }))).toMatchObject({ level: 1, method: null, url: null, exception: null });
  });

  it.each([
    nextcloudLine({ app: 'admin_audit' }), nextcloudLine({ level: '3' }), nextcloudLine({ level: 5 }),
    nextcloudLine({ reqId: null }), nextcloudLine({ reqId: ' ' }), nextcloudLine({ version: 'nginx' }),
    nextcloudLine({ time: '' }), nextcloudLine({ message: undefined }),
    '{"level":3,"time":"2026-12-20T10:00:00Z","message":"generic"}',
    '{"MESSAGE":"journal","PRIORITY":"3","__REALTIME_TIMESTAMP":"123456789"}',
    '[{"level":3}]', '{not json}', nextcloudLine().slice(0, -1),
  ])('does not recognize other or incomplete content: %s', (value) => {
    expect(readNextcloud(value)).toBeNull();
  });
});
