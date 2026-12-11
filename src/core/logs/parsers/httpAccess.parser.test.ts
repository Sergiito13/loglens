import { describe, expect, it } from 'vitest';
import { parseHttpAccessLine } from './httpAccess.parser';
import { parseLogText } from './parseLogText';

const common = "192.0.2.7 - - [11/Dec/2026:14:30:00 +0100] \"GET /api/health?full=1 HTTP/1.1\" 200 512";

describe('HTTP Access parser', () => {
  it('parses Common without turning codes into severities', () => {
    const raw = common.replace('200 512', '404 0');
    expect(parseHttpAccessLine(raw, 123)).toMatchObject({
      format: 'http-access', lineNumber: 123, timestamp: '2026-12-11T13:30:00Z', level: 'access', raw,
      metadata: {
        variant: 'common', client: '192.0.2.7', ident: null, user: null, method: 'GET',
        target: '/api/health?full=1', protocol: 'HTTP/1.1', status: 404, bytes: 0,
        offsetMinutes: 60, referer: null, userAgent: null,
      },
    });
  });
  it('preserves escaped fields in Combined and distinguishes missing from zero bytes', () => {
    const raw = common.replace('192.0.2.7 - -', '2001:db8::1 - alice')
      .replace('+0100', '-0330').replace('200 512', '503 -') + ' "-" "Agent \\"quoted\\" \\x22"';
    expect(parseHttpAccessLine(raw, 1)).toMatchObject({
      timestamp: '2026-12-11T18:00:00Z', level: 'access',
      metadata: { variant: 'combined', status: 503, bytes: null, client: '2001:db8::1', user: 'alice',
        referer: null, userAgent: 'Agent \\"quoted\\" \\x22', offsetMinutes: -210 },
    });
  });
  it('preserves unknown request text without making up structured fields', () => {
    for (const request of ['-', 'malformed request HTTP']) {
      const row = parseHttpAccessLine(common.replace('GET /api/health?full=1 HTTP/1.1', request), 1);
      expect(row?.metadata).toMatchObject({ request: request === '-' ? null : request, method: null, target: null, protocol: null });
    }
  });
  it('normalizes offset crossings and accepts hostname clients and valid leap days', () => {
    const raw = common.replace('192.0.2.7', 'client.example.test').replace('11/Dec/2026:14:30:00 +0100', '29/Feb/2024:00:15:00 +0530');
    expect(parseHttpAccessLine(raw, 1)?.timestamp).toBe('2024-02-28T18:45:00Z');
  });
  it.each([
    common.replace('11/Dec', '31/Nov'),
    common.replace('14:30:00', '24:00:00'),
    common.replace('+0100', '+0760'),
    common.replace('200 512', '700 512'),
    common.replace('512', '-2'),
    common.replace('512', '9007199254740992'),
    common.replace('192.0.2.7', '999.0.2.7'),
    common.replace('192.0.2.7', '2001:db8:::1'),
    common + ' "-"',
    common + ' "-" "broken',
    common + ' "-" "UA" "extra"',
    '2026/12/11 08:15:32 [error] 1234#0: *15 connect() failed',
  ])('rejects invalid or unsupported records: %s', (raw) => {
    expect(parseHttpAccessLine(raw, 1)).toBeNull();
  });
  it('reuses the registered text parser and preserves source line numbers', () => {
    const result = parseLogText('\uFEFF' + common + '\r\nbad\r\n\r\n' + common + ' "https://example.test/" "UA"', 'http-access');
    expect(result.entries.map((entry) => [entry.lineNumber, entry.metadata.variant])).toEqual([[1, 'common'], [4, 'combined']]);
    expect(result.issues.map(({ lineNumber }) => lineNumber)).toEqual([2]);
  });
});
