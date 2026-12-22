export const SYSLOG_FORMAT = 'syslog';
export const SYSLOG_NAME = 'Syslog';

export interface SyslogRecord {
  variant: 'RFC5424' | 'RFC3164';
  priority: number | null;
  sourceTimestamp: string | null;
  timestamp: string | null;
  host: string | null;
  app: string | null;
  procId: string | null;
  msgId: string | null;
  structuredData: string | null;
  message: string;
}

const priority = /^<(0|[1-9]\d{0,2})>/u;
const modern = /^1 ([!-~]{1,32}) ([!-~]{1,255}) ([!-~]{1,48}) ([!-~]{1,128}) ([!-~]{1,32}) /u;
const legacy = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ( [1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):([0-5]\d):([0-5]\d) ([!-~]{1,255}) (.+)$/u;
const tagged = /^([A-Za-z0-9_.@/-]{1,48})(?:\[([A-Za-z0-9_.-]{1,128})\])?: ?(.*)$/u;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const nil = (value: string) => value === '-' ? null : value;

function instant(source: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/u.exec(source);
  if (!match) return null;
  const [, wall, fraction = '', zone] = match;
  const date = new Date(wall + 'Z');
  if (wall.startsWith('0000-') || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== wall) return null;
  if (zone !== 'Z' && (zone === '-00:00' || Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4)) > 59)) return null;
  const value = new Date(wall + fraction.slice(0, 4) + zone);
  return Number.isFinite(value.getTime()) && value.getUTCFullYear() > 0 && value.getUTCFullYear() < 10000
    ? value.toISOString() : null;
}

// Structured data is inspected in a single pass; brackets inside quoted
// parameters are not delimiters. Preserve the source rather than decoding it.
function structuredEnd(line: string, start: number): number | null {
  if (line[start] === '-') return start + 1;
  let pos = start;
  const name = /[!#-\x3c\x3e-\x5c\x5e-\x7e]{1,32}/y;
  const readName = () => {
    name.lastIndex = pos;
    const match = name.exec(line);
    if (!match) return false;
    pos = name.lastIndex;
    return true;
  };
  if (line[pos] !== '[') return null;
  do {
    pos++;
    if (!readName()) return null;
    while (line[pos] === ' ') {
      pos++;
      if (!readName() || line[pos++] !== '=' || line[pos++] !== '"') return null;
      let closed = false;
      while (pos < line.length) {
        const ch = line[pos++];
        if (ch === '"') { closed = true; break; }
        if (ch === ']') return null;
        if (ch === '\\') {
          if (!['"', '\\', ']'].includes(line[pos])) return null;
          pos++;
        }
      }
      if (!closed) return null;
    }
    if (line[pos++] !== ']') return null;
  } while (line[pos] === '[');
  return pos;
}

/** Recognize wire-format records and conventional BSD text exports.
 * Without PRI or an explicit year/zone, do not infer severity or an instant. */
export function readSyslog(raw: string): SyslogRecord | null {
  const line = raw.replace(/^\uFEFF/u, '');
  if (/[\r\n]/u.test(line) || line.includes(String.fromCharCode(0))) return null;
  const pri = priority.exec(line);
  const number = pri ? Number(pri[1]) : null;
  if (number !== null && number > 191) return null;
  const body = pri ? line.slice(pri[0].length) : line;
  if (pri) {
    const header = modern.exec(body);
    if (header) {
      const [, source, host, app, procId, msgId] = header;
      const timestamp = source === '-' ? null : instant(source);
      if (source !== '-' && timestamp === null) return null;
      const end = structuredEnd(body, header[0].length);
      if (end === null || (end < body.length && body[end] !== ' ')) return null;
      return {
        variant: 'RFC5424', priority: number, sourceTimestamp: nil(source), timestamp,
        host: nil(host), app: nil(app), procId: nil(procId), msgId: nil(msgId),
        structuredData: nil(body.slice(header[0].length, end)),
        message: end < body.length ? body.slice(end + 1).replace(/^\uFEFF/u, '') : '',
      };
    }
  }
  const header = legacy.exec(body);
  if (!header) return null;
  const [, month, day, hour, minute, second, host, msg] = header;
  if (Number(day) > monthDays[months.indexOf(month)]) return null;
  const tag = tagged.exec(msg);
  if (!pri && !tag) return null;
  return {
    variant: 'RFC3164', priority: number, sourceTimestamp: month + ' ' + day + ' ' + hour + ':' + minute + ':' + second,
    timestamp: null, host, app: tag?.[1] ?? null, procId: tag?.[2] ?? null, msgId: null,
    structuredData: null, message: tag?.[3] ?? msg,
  };
}
