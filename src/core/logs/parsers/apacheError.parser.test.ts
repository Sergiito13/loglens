import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseApacheErrorLine } from './apacheError.parser';

const first = '[Thu Dec 17 10:11:12.123456 2026] [authz_core:error] [pid 42:tid 9007199254740993] [client [2001:db8::1]:443] AH01630: denied';
const second = '[Thu Dec  3 10:11:12 2026] [mpm_event:notice] [pid 42] startup notice';

describe('Apache 2.4 error log', () => {
  it('parses default request fields without changing time zones or IDs', () => {
    expect(parseApacheErrorLine('\uFEFF' + first, 20)).toMatchObject({
      lineNumber: 20, format: 'apache-error', timestamp: '2026-12-17T10:11:12.123456',
      level: 'error', raw: '\uFEFF' + first, message: 'AH01630: denied',
      metadata: { module: 'authz_core', processId: '42', threadId: '9007199254740993', client: '[2001:db8::1]:443', code: 'AH01630' },
    });
  });
  it('supports startup messages without thread, client or diagnostic code', () => {
    expect(parseApacheErrorLine(second, 1)).toMatchObject({
      timestamp: '2026-12-03T10:11:12', level: 'notice',
      metadata: { module: 'mpm_event', threadId: null, client: null, code: null },
    });
  });
  it('handles a system status before a code, but does not extract code from message text', () => {
    expect(parseApacheErrorLine(first.replace('AH01630:', '(13)Permission denied: AH01630:'), 1)?.metadata.code).toBe('AH01630');
    expect(parseApacheErrorLine(first.replace('AH01630:', 'not a code: AH01630:'), 1)?.metadata.code).toBeNull();
  });
  it('decodes the native source, APR status and remote peer in prefix order', () => {
    const raw = '[Thu Dec 17 10:11:12.123456 2026] [proxy:trace8] [pid 42:tid 0xAA] mod_proxy.c:517: (111)Connection refused: [remote 2001:db8::1:443] AH00957: backend diagnostic';
    expect(parseApacheErrorLine(raw, 4)).toMatchObject({
      message: 'AH00957: backend diagnostic',
      metadata: { remote: '2001:db8::1:443', client: null, status: '(111)Connection refused', sourceLocation: 'mod_proxy.c:517', code: 'AH00957' },
    });
  });
  it('rejects invalid date, time and malformed client prefixes', () => {
    for (const raw of [first.replace('Dec 17', 'Feb 30'), first.replace('10:11', '24:00'), first.replace(']:443]', ']:443'), first.replace('[pid 42', '[pid x')]) {
      expect(parseApacheErrorLine(raw, 1)).toBeNull();
    }
  });
  it('detects Apache by content and does not misclassify Nginx or Apache access logs', () => {
    const nginx = '2026/12/17 10:10:00 [error] 1234#0: open() failed';
    const access = '192.0.2.1 - - [17/Dec/2026:10:15:32 +0000] "GET / HTTP/1.1" 200 512';
    expect(detectLogFormat(first + '\r\n' + second).format).toBe('apache-error');
    expect(detectLogFormat(nginx).format).toBe('nginx-error');
    expect(detectLogFormat(access).format).toBe('http-access');
    expect(detectLogFormat(first + '\n' + access).format).toBe('unknown');
  });
});
