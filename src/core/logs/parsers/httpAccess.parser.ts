import type { LogEntry, LogParser } from './types';

export const HTTP_ACCESS_FORMAT = 'http-access';
export const HTTP_ACCESS_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'TRACE'] as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE = /^(?<day>\d{2})\/(?<month>[A-Za-z]{3})\/(?<year>\d{4}):(?<time>\d{2}:\d{2}:\d{2}) (?<sign>[+-])(?<hours>\d{2})(?<minutes>\d{2})$/;
// Preserve server-specific escaping rather than guessing how to decode its bytes.
const QUOTED = String.raw`"((?:[^"\\\r\n]|\\[^\r\n])*)"`;
const ACCESS = new RegExp(
  String.raw`^(\S+)[ \t]+(\S+)[ \t]+(\S+)[ \t]+\[([^\]\r\n]+)\][ \t]+` +
  QUOTED + String.raw`[ \t]+([1-5]\d{2})[ \t]+(\d+|-)` +
  `(?:[ \\t]+${QUOTED}[ \\t]+${QUOTED})?$`,
);
const REQUEST = /^([!#$%&'*+.^_\x60|~\w-]+) ([^ \t]+)(?: (HTTP\/\d+(?:\.\d+)?))?$/;

function parseTime(value: string) {
  const match = DATE.exec(value)?.groups;
  if (!match) return null;
  const month = MONTHS.findIndex((item) => item.toLowerCase() === match.month.toLowerCase()) + 1;
  const hours = Number(match.hours);
  const minutes = Number(match.minutes);
  if (!month || hours > 23 || minutes > 59 || match.year === '0000') return null;
  const wallTime = `${match.year}-${String(month).padStart(2, '0')}-${match.day}T${match.time}`;
  const wallMs = Date.parse(wallTime + 'Z');
  if (!Number.isFinite(wallMs) || new Date(wallMs).toISOString().slice(0, 19) !== wallTime) return null;
  const offsetMinutes = (match.sign === '-' ? -1 : 1) * (hours * 60 + minutes) || 0;
  const timestamp = new Date(wallMs - offsetMinutes * 60_000).toISOString().replace('.000Z', 'Z');
  return { timestamp, offsetMinutes };
}

function validClient(value: string) {
  if (value === '-') return true;
  if (value.includes(':')) {
    if (!/^[\da-f:.]+$/i.test(value)) return false;
    try {
      return !!new URL(`http://[${value}]/`).hostname;
    } catch {
      return false;
    }
  }
  if (/^[\d.]+$/.test(value) && value.includes('.')) {
    const octets = value.split('.');
    return octets.length === 4 && octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255);
  }
  return value.length <= 254 && value.replace(/\.$/, '').split('.').every(
    (part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part),
  );
}

const present = (value: string | undefined) => value === undefined || value === '-' ? null : value;

export function parseHttpAccessLine(raw: string, lineNumber: number): LogEntry | null {
  const match = ACCESS.exec(raw.replace(/^\uFEFF/, '').trim());
  if (!match) return null;
  const [, client, ident, user, localTime, request, status, size, referer, userAgent] = match;
  const time = parseTime(localTime);
  const bytes = size === '-' ? null : Number(size);
  if (!time || !validClient(client) || (bytes !== null && !Number.isSafeInteger(bytes))) return null;

  // Nginx/Apache can log a missing or malformed request verbatim. Keep it
  // searchable without guessing a method, a target, or a protocol from it.
  const parsed = request === '-' || !request ? null : REQUEST.exec(request);
  return {
    format: HTTP_ACCESS_FORMAT,
    lineNumber,
    timestamp: time.timestamp,
    level: 'access',
    message: present(request) ?? '',
    raw,
    metadata: {
      variant: referer === undefined ? 'common' : 'combined',
      client: present(client),
      ident: present(ident),
      user: present(user),
      localTime,
      offsetMinutes: time.offsetMinutes,
      request: present(request),
      method: parsed?.[1] ?? null,
      target: parsed?.[2] ?? null,
      protocol: parsed?.[3] ?? null,
      status: Number(status),
      bytes,
      referer: present(referer),
      userAgent: present(userAgent),
    },
  };
}

export const httpAccessParser: LogParser = {
  format: HTTP_ACCESS_FORMAT,
  parseLine: parseHttpAccessLine,
};
