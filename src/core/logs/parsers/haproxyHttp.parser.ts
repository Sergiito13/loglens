import { readSyslog } from './syslogSyntax';
import type { LogEntry, LogParser } from './types';

export const HAPROXY_HTTP_FORMAT = 'haproxy-http';
export const HAPROXY_HTTP_NAME = 'HAProxy HTTP';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIMER = /^(-1|\d{1,15})$/u;
const COUNTER = /^\d{1,15}$/u;
// Native option httplog: TR/Tw/Tc/Tr/Ta, two cookies, termination state,
// process/frontend/backend/server/retries, queues, optional capture groups, quoted request.
const HEADER = /^(\S{1,64}):(\d{1,5}) \[(\d{2})\/([A-Z][a-z]{2})\/(\d{4}):(\d{2}:\d{2}:\d{2}\.\d{3})\] (\S{1,256}) ([^\s/]{1,256})\/([^\s/]{1,256}) (\S{1,96}) (\d{3}) (\+?\d{1,15}) (\S+) (\S+) ([A-Za-z?-]{4}) (\S{1,96}) (\S{1,32})(?: \{[^}\r\n]*\}){0,2} "([^"\r\n]*)"$/u;

function wallClock(day: string, month: string, year: string, clock: string): string | null {
  const number = MONTHS.indexOf(month) + 1;
  if (!number || year === '0000') return null;
  const stamp = year + '-' + String(number).padStart(2, '0') + '-' + day + 'T' + clock;
  const date = new Date(stamp + 'Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, -1) === stamp ? stamp : null;
}

function sourceAddress(value: string): boolean {
  const address = value.replace(/^\[([^\]]+)\]$/u, '$1');
  if (address.includes(':')) {
    if (!/^[\da-f:.]+$/iu.test(address)) return false;
    try {
      return new URL('http://[' + address + ']/').hostname.startsWith('[');
    } catch { return false; }
  }
  return /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(address)
    && address.split('.').every(part => Number(part) <= 255);
}

function measured(value: string): number | null {
  return value === '-1' || value.startsWith('+') ? null : Number(value);
}

function counters(value: string, count: number, allowRedispatch = false): string[] | null {
  const parts = value.split('/');
  return parts.length === count && parts.every((part, i) =>
    COUNTER.test(allowRedispatch && i === count - 1 ? part.replace(/^\+/u, '') : part))
    ? parts : null;
}

export function parseHaproxyHttpLine(raw: string, lineNumber: number): LogEntry | null {
  const line = raw.replace(/^\uFEFF/u, '');
  if (/[\r\n]/u.test(line) || line.includes(String.fromCharCode(0))) return null;
  const envelope = readSyslog(line);
  if (envelope && envelope.app !== 'haproxy') return null;
  const match = HEADER.exec(envelope?.message ?? line);
  if (!match) return null;
  const [, client, port, day, month, year, clock, frontend, backend, server, timeFields, code, size,
    , , termination, connections, queues, request] = match;
  const status = Number(code);
  const timestamp = wallClock(day, month, year, clock);
  if (!timestamp || !sourceAddress(client) || Number(port) > 65535 ||
      (status !== 0 && (status < 100 || status > 599))) return null;
  const timings = timeFields.split('/');
  if (timings.length !== 5 || !timings.slice(0, 4).every(value => TIMER.test(value))
      || !TIMER.test(timings[4].replace(/^\+(?=\d)/u, ''))) return null;
  const conn = counters(connections, 5, true);
  const queue = counters(queues, 2);
  if (!conn || !queue) return null;
  // Request may be malformed (<BADREQ>/<BADCON> or other parser error). Preserve the source;
  // do not infer HTTP method, route or severity from the text.
  const http = /^([!#$%&'*+.^_\x60|~\dA-Za-z-]{1,32}) (\S+) HTTP\/\d(?:\.\d)?$/u.exec(request);
  const method = http?.[1] ?? null;
  const path = http?.[2].split('?', 1)[0].slice(0, 2048) ?? null;
  const bytes = size.startsWith('+') ? null : Number(size);
  return {
    format: HAPROXY_HTTP_FORMAT, lineNumber, timestamp, level: 'access',
    message: method && path !== null ? method + ' ' + path : request.slice(0, 2048), raw,
    metadata: {
      client, port: Number(port), frontend, backend, server, status, termination,
      method, path, requestMs: measured(timings[0]), queueMs: measured(timings[1]),
      connectMs: measured(timings[2]), responseMs: measured(timings[3]),
      activeMs: measured(timings[4]), activeLowerBoundMs: timings[4].startsWith('+') ? Number(timings[4].slice(1)) : null,
      bytes, bytesLowerBound: size.startsWith('+') ? Number(size.slice(1)) : null,
      activeConnections: Number(conn[0]), frontendConnections: Number(conn[1]), backendConnections: Number(conn[2]),
      serverConnections: Number(conn[3]), retries: Number(conn[4].replace(/^\+/u, '')),
      redispatched: conn[4].startsWith('+'), serverQueue: Number(queue[0]), backendQueue: Number(queue[1]),
      syslogTimestamp: envelope?.timestamp ?? null,
    },
  };
}

export const haproxyHttpParser: LogParser = { format: HAPROXY_HTTP_FORMAT, parseLine: parseHaproxyHttpLine };
