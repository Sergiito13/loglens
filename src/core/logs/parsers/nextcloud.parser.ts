import { NEXTCLOUD_FORMAT, readNextcloud } from './nextcloudSyntax';
import type { LogEntry, LogParser } from './types';

export const NEXTCLOUD_LEVELS = ['DEBUG', 'INFO', 'WARNING', 'ERROR', 'FATAL'] as const;
const iso = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/u;
const className = /^\\?[\p{L}_][\p{L}\p{N}_]*(?:\\[\p{L}_][\p{L}\p{N}_]*)*$/u;

export function nextcloudInstant(source: string): string | null {
  const match = iso.exec(source.trim());
  if (!match) return null;
  const [, wallTime, fraction = '', zone] = match;
  const wall = new Date(wallTime + 'Z');
  if (wallTime.startsWith('0000-') || !Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, 19) !== wallTime) return null;
  if (zone !== 'Z' && (zone === '-00:00' || Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4)) > 59)) return null;
  const instant = new Date(wallTime + fraction.slice(0, 4) + zone);
  return Number.isFinite(instant.getTime()) && instant.getUTCFullYear() > 0 && instant.getUTCFullYear() < 10000
    ? instant.toISOString() : null;
}

function safeField(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value.trim() && value.length <= limit && !/[\r\n]/u.test(value) && !value.includes(String.fromCharCode(0))
    ? value : null;
}

function prettyTrace(trace: unknown): string | null {
  if (!Array.isArray(trace) || trace.length === 0) return null;
  const frames = trace.slice(0, 16).flatMap((frame: unknown, index) => {
    if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return [];
    const { file, line, class: owner, function: fn, type } = frame as Record<string, unknown>;
    const path = safeField(file, 160);
    const call = (safeField(owner, 100) ?? '') + (type === '::' || type === '->' ? type : '') + (safeField(fn, 100) ?? '');
    if (!path && !call) return [];
    const at = Number.isSafeInteger(line) && typeof line === 'number' && line > 0 ? ':' + line : '';
    return ['#' + index + ' ' + (path ? path + at + (call ? ' ' : '') : '') + call];
  });
  if (trace.length > 16) frames.push('… más marcos en la línea original');
  return frames.join('\n') || null;
}

export function parseNextcloudLine(raw: string, lineNumber: number): LogEntry | null {
  const row = readNextcloud(raw);
  if (!row) return null;
  const kind = safeField(row.exception?.Exception ?? row.exception?.class, 256);
  const app = row.app === 'no app in context' || row.app === '--' ? null : safeField(row.app, 128);
  return {
    format: NEXTCLOUD_FORMAT, lineNumber, timestamp: nextcloudInstant(row.time),
    level: NEXTCLOUD_LEVELS[row.level], message: row.message, raw,
    metadata: {
      reqId: row.reqId === '--' ? null : safeField(row.reqId, 256),
      sourceTimestamp: row.time, app, method: safeField(row.method, 32),
      // Do not surface query parameters in the structured preview.
      path: safeField(row.url?.split(/[?#]/u, 1)[0], 1024),
      version: row.version,
      exceptionClass: kind && className.test(kind) ? kind : null,
      trace: prettyTrace(row.exception?.Trace ?? row.exception?.trace),
    },
  };
}

export const nextcloudParser: LogParser = { format: NEXTCLOUD_FORMAT, parseLine: parseNextcloudLine };
