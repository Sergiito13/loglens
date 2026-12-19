import { describe, expect, it } from 'vitest';
import { parseCaddyAccessLine } from './caddyAccess.parser';
import { caddyRow } from './fixtures/caddyAccessFixture';

describe('Caddy Access parser', () => {
  it('converts seconds to milliseconds and keeps the original line', () => {
    const raw = caddyRow({ request: { method: 'GET', uri: '/café?token=synthetic', host: 'APP.example',
      headers: { Authorization: ['test-only'] } } });
    expect(parseCaddyAccessLine(raw, 9)).toMatchObject({ raw, lineNumber: 9, message: 'GET /café',
      metadata: { method: 'GET', path: '/café', host: 'app.example', status: 200, durationMs: 125, size: 12 } });
    expect(Object.keys(parseCaddyAccessLine(raw, 9)!.metadata)).toHaveLength(6);
  });
  it('omits missing and invalid metrics instead of substituting zero', () => {
    expect(parseCaddyAccessLine(caddyRow({ duration: -1, size: '20' }), 1)?.metadata)
      .toEqual({ method: 'GET', path: '/health', host: 'app.example', status: 200 });
    expect(parseCaddyAccessLine(caddyRow({ duration: 0, size: 0 }), 1)?.metadata)
      .toMatchObject({ durationMs: 0, size: 0 });
  });
  it('keeps logged NOP separate from an explicit HTTP status', () => {
    expect(parseCaddyAccessLine(caddyRow({ status: 0, msg: 'NOP' }), 1)?.metadata.status).toBe(0);
  });
});
