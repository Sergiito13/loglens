import type { LogEntry, LogParser } from './types';

export const REDIS_SERVER_FORMAT = 'redis-server';
export const REDIS_SERVER_NAME = 'Redis Server';
export const REDIS_LEVELS = { '.': 'DEBUG', '-': 'VERBOSE', '*': 'NOTICE', '#': 'WARNING' } as const;
export const REDIS_ROLES = { M: 'Principal', S: 'Réplica', C: 'Proceso hijo', X: 'Sentinel' } as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Native serverLogRaw() prefix: the server's wall clock, without an offset.
// Raw crash dumps and async signal-handler records lack these fields.
const HEADER = /^([1-9]\d{0,9}):([MSCX]) (\d{2}) ([A-Z][a-z]{2}) (\d{4}) (\d{2}:\d{2}:\d{2}\.\d{3}) ([.\-*#]) (.*)$/u;

export function parseRedisServerLine(raw: string, lineNumber: number): LogEntry | null {
  const match = HEADER.exec(raw.replace(/^\uFEFF/u, ''));
  if (!match) return null;
  const [, pid, role, day, month, year, clock, symbol, message] = match;
  const monthNumber = MONTHS.indexOf(month) + 1;
  if (monthNumber === 0 || year === '0000') return null;
  const timestamp = year + '-' + String(monthNumber).padStart(2, '0') + '-' + day + 'T' + clock;
  const wall = new Date(timestamp + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, -1) !== timestamp) return null;
  return {
    format: REDIS_SERVER_FORMAT, lineNumber, timestamp, raw, message,
    level: REDIS_LEVELS[symbol as keyof typeof REDIS_LEVELS],
    metadata: { pid, role, symbol, roleName: REDIS_ROLES[role as keyof typeof REDIS_ROLES] },
  };
}

export const redisServerParser: LogParser = { format: REDIS_SERVER_FORMAT, parseLine: parseRedisServerLine };
