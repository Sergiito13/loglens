import { describe, expect, it } from 'vitest';
import { readCaddyAccess } from './caddyAccessSyntax';

const entry = { logger: 'http.log.access.log0', ts: 1700000000.125, msg: 'handled request',
  request: { method: 'GET', uri: '/health', host: 'app.example' }, status: 200 };

describe('Caddy access signature', () => {
  it('recognizes the access logger and converts fractional Unix seconds', () => {
    expect(readCaddyAccess(JSON.stringify(entry))?.timestamp).toBe('2023-11-14T22:13:20.125Z');
    expect(readCaddyAccess(JSON.stringify({ ...entry, logger: 'http.log.access' }))).not.toBeNull();
  });
  it.each([
    { logger: 'http.log.error' }, { logger: 'http.handlers.reverse_proxy' }, { logger: 'http.log.accessory' },
    { logger: undefined }, { request: null }, { request: { ...entry.request, uri: '/bad path' } },
    { ts: '1700000000' }, { ts: 1e99 }, { status: 0 }, { status: 600 }, { status: '200' },
  ])('does not claim invalid or unrelated JSON: %o', override => {
    expect(readCaddyAccess(JSON.stringify({ ...entry, ...override }))).toBeNull();
  });
  it('recognizes Caddy NOP without changing the original status', () => {
    expect(readCaddyAccess(JSON.stringify({ ...entry, msg: 'NOP', status: 0 }))?.fields.status).toBe(0);
  });
  it('ignores malformed JSON and arrays', () => {
    expect(readCaddyAccess('{not-json}')).toBeNull();
    expect(readCaddyAccess(JSON.stringify([entry]))).toBeNull();
  });
});
