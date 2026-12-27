import type { LogEntry, LogParser } from './types';

export const LINUX_AUDITD_FORMAT = 'linux-auditd';
export const LINUX_AUDITD_NAME = 'Linux Auditd';
export const AUDIT_RECORD_TYPE = /^[A-Z][A-Z0-9_]{0,63}$/u;
export const AUDIT_HOST = /^[A-Za-z0-9_.:@-]{1,253}$/u;
export const AUDIT_OUTCOMES = ['success', 'failure', 'mixed', 'unknown'] as const;
export type AuditOutcome = typeof AUDIT_OUTCOMES[number];

const envelope = /^(?:node=([A-Za-z0-9_.:@-]{1,253}) )?type=([A-Z][A-Z0-9_]{0,63}) msg=audit\((\d{1,12})\.(\d{3}):(\d{1,20})\):(?:[ \t](.*))?$/u;

/** Only scan complete fields; text inside quoted fields is not a top-level result. */
function fields(payload: string): Array<[string, string, string]> {
  const values: Array<[string, string, string]> = [];
  const tokens = /(?:^|[ \t])([A-Za-z0-9_]+)=(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^"' \t\r\n]+))(?=[ \t]|$)/gu;
  let previousEnd = 0;
  for (const match of payload.matchAll(tokens)) {
    if (payload.slice(previousEnd, match.index).trim()) break;
    values.push([match[1], match[2] ?? match[3] ?? match[4], match[2] !== undefined ? '"' : match[3] !== undefined ? "'" : '']);
    previousEnd = match.index + match[0].length;
  }
  return values;
}

function resultBits(payload: string, allowNested: boolean): number {
  let bits = 0;
  for (const [name, value, quote] of fields(payload.split('\x1d', 1)[0])) {
    if ((name === 'success' && value === 'yes') || (name === 'res' && value === 'success')) bits |= 1;
    if ((name === 'success' && value === 'no') || (name === 'res' && value === 'failed')) bits |= 2;
    if (allowNested && name === 'msg' && quote === "'") bits |= resultBits(value, false);
  }
  return bits;
}

export function outcomeFromBits(bits: number): AuditOutcome {
  return bits === 1 ? 'success' : bits === 2 ? 'failure' : bits === 3 ? 'mixed' : 'unknown';
}

export function parseLinuxAuditdLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > 1024 * 1024) return null;
  const match = envelope.exec(raw.trim());
  if (!match) return null;
  const [, host, recordType, seconds, fraction, serial, payload = ''] = match;
  const numericTime = Number(seconds) * 1000 + Number(fraction);
  if (!Number.isSafeInteger(numericTime) || numericTime > 253402300799999) return null;
  const timestamp = new Date(numericTime).toISOString();
  const auditId = `${seconds}.${fraction}:${serial}`;
  const eventKey = JSON.stringify([host ?? null, auditId]);
  const bits = resultBits(payload, /^(?:USER_|CRED_)/u.test(recordType));
  return {
    format: LINUX_AUDITD_FORMAT, lineNumber, timestamp, level: 'Sin nivel',
    message: payload, raw,
    metadata: { recordType, auditId, eventKey, host: host ?? null, outcome: outcomeFromBits(bits), resultBits: bits },
  };
}

export const linuxAuditdParser: LogParser = { format: LINUX_AUDITD_FORMAT, parseLine: parseLinuxAuditdLine };
