import { describe, expect, it } from 'vitest';
import { traefikRow } from './fixtures/traefikAccessFixture';
import { parseTraefikAccessLine } from './traefikAccess.parser';

describe('Traefik access parser', () => {
  it('preserves physical line and original record, converts nanoseconds and omits query from summaries', () => {
    const raw = traefikRow();
    expect(parseTraefikAccessLine(raw, 7)).toEqual({
      format: 'traefik-access', lineNumber: 7, level: 'access', timestamp: '2026-12-19T02:00:00.123456789Z',
      raw, message: 'GET /demo', metadata: {
        method: 'GET', path: '/demo', downstreamStatus: 200, originStatus: 200,
        durationMs: 12.5, originDurationMs: 10, retries: 0, router: 'demo@docker', service: 'api@docker',
      },
    });
  });
  it('keeps explicit zero distinct from omitted or invalid origin status', () => {
    expect(parseTraefikAccessLine(traefikRow({ OriginStatus: 0, DownstreamStatus: 302 }), 2)?.metadata.originStatus).toBe(0);
    for (const OriginStatus of [undefined, '0', 99]) {
      const row = traefikRow({ OriginStatus, Duration: -1, RetryAttempts: 1.5 });
      expect(parseTraefikAccessLine(row, 2)?.metadata).not.toHaveProperty('originStatus');
      expect(parseTraefikAccessLine(row, 2)?.metadata).not.toHaveProperty('durationMs');
      expect(parseTraefikAccessLine(row, 2)?.metadata).not.toHaveProperty('retries');
    }
  });
  it('retains the actual client status separately from the proxying outcome', () => {
    expect(parseTraefikAccessLine(traefikRow({ OriginStatus: 502, DownstreamStatus: 503 }), 3)?.metadata)
      .toMatchObject({ originStatus: 502, downstreamStatus: 503 });
  });
  it('rejects invalid records', () => {
    expect(parseTraefikAccessLine(traefikRow({ DownstreamStatus: null }), 1)).toBeNull();
  });
});
