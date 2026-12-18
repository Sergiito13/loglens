export const PHP_FPM_SLOW_FORMAT = 'php-fpm-slow';
export const PHP_FPM_SLOW_NAME = 'PHP-FPM Slow Log';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Native records are plain text; reject control characters in user-provided data.
// eslint-disable-next-line no-control-regex
const HEADER = /^\[(\d{2})-([A-Z][a-z]{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})(?:\.(\d{6}))?\] \[pool ([^\]\r\n\x00-\x1f]{1,128})\] pid ([1-9]\d{0,9})[ \t]*$/;
// eslint-disable-next-line no-control-regex
const SCRIPT = /^script_filename = ([^\r\n\x00-\x1f]+)$/;
const FRAME_HEAD = /^\[0x(?:[\da-f]{8}|[\da-f]{16})\] /i;
const FRAME_LINE = /^\d{1,10}[ \t]*$/;
export const PHP_FPM_DUMP_FAILURE = '+++ dump failed';
export const PHP_FPM_MAX_LINE = 16_384;

export interface PhpFpmSlowHeader {
  localTime: string;
  /** Local wall-clock represented on a UTC axis only for ordering/bucketing. */
  wallTimeMs: number;
  pool: string;
  pid: number;
}
export interface PhpFpmSlowFrame { functionName: string; file: string; line: number }

export function parsePhpFpmSlowHeader(line: string): PhpFpmSlowHeader | null {
  if (line.length > 512) return null;
  const m = HEADER.exec(line.replace(/^\uFEFF/, ''));
  if (!m) return null;
  const [day, month, year, hour, minute, second, micros, pool, pid] = m.slice(1);
  const monthIndex = MONTHS.indexOf(month);
  if (monthIndex < 0 || +year < 1970 || !pool.trim()) return null;
  const wallTimeMs = Date.UTC(+year, monthIndex, +day, +hour, +minute, +second, +(micros?.slice(0, 3) ?? 0));
  const wall = new Date(wallTimeMs);
  if (wall.getUTCMonth() !== monthIndex || wall.getUTCDate() !== +day ||
      wall.getUTCHours() !== +hour || wall.getUTCMinutes() !== +minute || wall.getUTCSeconds() !== +second) return null;
  return { localTime: m[0].slice(1, m[0].indexOf(']')), wallTimeMs, pool, pid: +pid };
}

export function parsePhpFpmSlowScript(line: string): string | null {
  if (line.length > PHP_FPM_MAX_LINE) return null;
  return SCRIPT.exec(line)?.[1]?.trim() || null;
}

export function parsePhpFpmSlowFrame(line: string): PhpFpmSlowFrame | null {
  if (line.length > PHP_FPM_MAX_LINE || !line.startsWith('[0x')) return null;
  const prefix = FRAME_HEAD.exec(line);
  if (!prefix) return null;
  const start = prefix[0].length;
  const call = line.indexOf('() ', start);
  const number = line.lastIndexOf(':');
  if (call <= start || number <= call + 3 || !FRAME_LINE.test(line.slice(number + 1))) return null;
  return { functionName: line.slice(start, call), file: line.slice(call + 3, number), line: +line.slice(number + 1) };
}

/** Require a native header followed by its script and at least one frame or failure marker.
 * A filename, one matching line, or a decorated container/error log is not enough.
 */
export function countPhpFpmSlowSampleMatches(lines: readonly string[], byteSampleTruncated = false): number {
  let matches = 0;
  let header = false;
  let script = false;
  let evidence = false;
  for (let i = 0; i < lines.length - (byteSampleTruncated ? 1 : 0); i++) {
    const line = lines[i];
    if (parsePhpFpmSlowHeader(line)) {
      header = true; script = false; evidence = false;
    } else if (header && !script && parsePhpFpmSlowScript(line)) {
      script = true;
    } else if (script && (parsePhpFpmSlowFrame(line) || line === PHP_FPM_DUMP_FAILURE)) {
      matches += evidence ? 1 : 3;
      evidence = true;
    } else {
      header = false; script = false; evidence = false;
    }
  }
  return matches;
}
