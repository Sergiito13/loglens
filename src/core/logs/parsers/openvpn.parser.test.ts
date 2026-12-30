import { describe, expect, it } from 'vitest';
import { parseOpenvpnLine } from './openvpn.parser';
import { detectLogFormat } from '../detection/detectLogFormat';
const prefix='2026-12-30 10:00:00 ';
const peer='client-a/192.0.2.1:12345 ';
describe('OpenVPN native logging',()=>{
 it('preserves local wall time without inventing timezone',()=>{
  expect(parseOpenvpnLine(prefix+peer+'TLS: Username/Password authentication succeeded for username \'demo\'',8)).toMatchObject({lineNumber:8,timestamp:'2026-12-30T10:00:00',metadata:{category:'authSuccess',username:'demo',peer:'client-a',endpoint:'192.0.2.1:12345'}});
 });
 it('normalizes explicit offsets and exact failure reasons',()=>{
  expect(parseOpenvpnLine('2026-12-30T10:00:00+02:00 '+peer+'TLS Error: TLS handshake failed',2)).toMatchObject({timestamp:'2026-12-30T08:00:00.000Z',level:'ERROR',metadata:{category:'tlsError'}});
 });
 it('distinguishes peer connection, exit and pending authentication',()=>{
  expect(parseOpenvpnLine(prefix+'192.0.2.1:12345 [client-a] Peer Connection Initiated with [AF_INET]192.0.2.1:12345',1)?.metadata.category).toBe('connection');
  expect(parseOpenvpnLine(prefix+peer+'SIGTERM[soft,ping-restart] received, client-instance exiting',1)?.metadata.category).toBe('disconnect');
  expect(parseOpenvpnLine(prefix+peer+'TLS: Username/Password authentication deferred for username \'demo\'',1)?.metadata.category).toBe('authPending');
 });
 it('rejects invalid date, unrelated messages and status files',()=>{
  expect(parseOpenvpnLine('2026-02-31 10:00:00 TLS Error: TLS handshake failed',1)).toBeNull();
  expect(parseOpenvpnLine(prefix+'application says TLS Error: TLS handshake failed',1)).toBeNull();
  expect(parseOpenvpnLine('CLIENT_LIST,client-a,192.0.2.1:12345',1)).toBeNull();
  expect(detectLogFormat(prefix+'ordinary log').format).not.toBe('openvpn');
  expect(detectLogFormat(prefix+'WARNING: TLS configuration').format).not.toBe('openvpn');
  expect(parseOpenvpnLine(prefix+'999.0.2.1:12345 TLS Error: TLS handshake failed',1)).toBeNull();
 });
 it('requires native markers',()=>{
  expect(detectLogFormat(prefix+'OpenVPN 2.6.14 x86_64-pc-linux-gnu\n'+prefix+peer+'TLS: Username/Password authentication failed for username \'demo\'').format).toBe('openvpn');
 });
});