import type { LogEntry, LogParser } from './types';

export const APACHE_ERROR_FORMAT = 'apache-error';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const APACHE_HEADER = /^\[(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?<month>[A-Z][a-z]{2}) +(?<day>\d{1,2}) (?<clock>\d{2}:\d{2}:\d{2})(?:\.(?<fraction>\d{6}))? (?<year>\d{4})\][ \t]+\[(?<module>[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}):(?<level>emerg|alert|crit|error|warn|notice|info|debug|trace[1-8])\][ \t]+\[pid (?<pid>\d+)(?::tid (?<tid>\d+|0x[0-9a-fA-F]+))?\][ \t]+(?<payload>\S.*)$/u;
const CLIENT = /^\[client (?<client>(?:\[[^\]\s]+\](?::\d+)?|[^\]\s]+))\][ \t]+(?<message>\S.*)$/u;
const ERROR_CODE = /^(?:\(-?\d{1,10}\)[^\r\n]{0,160}?:[ \t]+)?(?<code>AH\d{5}):[ \t]+/u;

export function parseApacheErrorLine(raw: string, lineNumber: number): LogEntry | null {
  const match = APACHE_HEADER.exec(raw.replace(/^\uFEFF/u, '').trim());
  if (!match?.groups) return null;
  const { month, day, clock, fraction, year, module, level, pid, tid, payload } = match.groups;
  const monthNumber = MONTHS.indexOf(month) + 1;
  if (!monthNumber || Number(year) < 1000) return null;

  // Validate the calendar without claiming that the server logged in UTC.
  const dayText = day.padStart(2, '0');
  const timestamp = year + '-' + String(monthNumber).padStart(2, '0') + '-' + dayText + 'T' + clock;
  const utcForValidation = new Date(timestamp + 'Z');
  if (Number.isNaN(utcForValidation.valueOf()) || utcForValidation.toISOString().slice(0, 19) !== timestamp) return null;

  const clientMatch = CLIENT.exec(payload)?.groups;
  if (!clientMatch && payload.startsWith('[client ')) return null;
  const message = clientMatch?.message ?? payload;
  return {
    format: APACHE_ERROR_FORMAT,
    lineNumber,
    timestamp: fraction ? timestamp + '.' + fraction : timestamp,
    level,
    message,
    raw,
    metadata: {
      module,
      // Preserve exact OS identifiers without rounding large thread IDs.
      processId: pid,
      threadId: tid ?? null,
      client: clientMatch?.client ?? null,
      code: ERROR_CODE.exec(message)?.groups?.code ?? null,
    },
  };
}

export const apacheErrorParser: LogParser = {
  format: APACHE_ERROR_FORMAT,
  parseLine: parseApacheErrorLine,
};
