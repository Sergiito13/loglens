import { CADDY_ACCESS_FORMAT, readCaddyAccess } from './caddyAccessSyntax';
import type { LogEntry, LogParser } from './types';

export function parseCaddyAccessLine(raw: string, lineNumber: number): LogEntry | null {
  const match = readCaddyAccess(raw);
  if (!match) return null;
  const { fields, timestamp } = match;
  const { request: { method, uri, host }, status, duration, size } = fields;
  const path = uri.split(/[?#]/u, 1)[0].slice(0, 2048);
  const durationMs = typeof duration === 'number' && duration >= 0 ? duration * 1000 : NaN;
  return {
    format: CADDY_ACCESS_FORMAT, lineNumber, timestamp, level: 'access',
    message: method + ' ' + path, raw,
    metadata: {
      host: host.toLowerCase(), method, path, status,
      ...(Number.isFinite(durationMs) ? { durationMs } : {}),
      ...(typeof size === 'number' && Number.isSafeInteger(size) && size >= 0 ? { size } : {}),
    },
  };
}

export const caddyAccessParser: LogParser = { format: CADDY_ACCESS_FORMAT, parseLine: parseCaddyAccessLine };
