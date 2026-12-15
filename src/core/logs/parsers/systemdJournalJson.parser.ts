import type { LogEntry, LogMetadataValue, LogParser } from './types';

export const SYSTEMD_JOURNAL_FORMAT = 'systemd-journal-json';
export const SYSTEMD_JOURNAL_NAME = 'systemd / Journal JSON';

const priorities = ['emerg', 'alert', 'crit', 'error', 'warn', 'notice', 'info', 'debug'] as const;
const decimal = /^[0-9]{1,20}$/u;
const bootIdPattern = /^[a-f0-9]{32}$/iu;
const maxDateMicroseconds = 8_640_000_000_000_000_999n;

export function isSystemdJournalError(level: string): boolean {
  return level === 'emerg' || level === 'alert' || level === 'crit' || level === 'error';
}

export function isSystemdJournalService(value: string): boolean {
  return value.length <= 256 && value.trim().length > 0 && !/[\r\n\t]/u.test(value);
}

export function isSystemdJournalBootId(value: string): boolean {
  return bootIdPattern.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readJournalRecord(raw: string): Record<string, unknown> | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}') ||
      !line.includes('"__REALTIME_TIMESTAMP"') || !line.includes('"_BOOT_ID"')) return null;
  let record: unknown;
  try {
    record = JSON.parse(line) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(record)) return null;

  // journalctl -o json always emits these addressing fields, even with --output-fields.
  // Never identify a generic {MESSAGE, PRIORITY} object as a journal entry.
  const sourceTimestamp = asString(record.__REALTIME_TIMESTAMP);
  const monotonic = asString(record.__MONOTONIC_TIMESTAMP);
  if (!sourceTimestamp || !decimal.test(sourceTimestamp) ||
      BigInt(sourceTimestamp) > maxDateMicroseconds ||
      !isSystemdJournalBootId(asString(record._BOOT_ID) ?? '') ||
      (!asString(record.__CURSOR) && !(monotonic && decimal.test(monotonic)))) return null;
  return record;
}

export function isSystemdJournalJsonLine(raw: string): boolean {
  return readJournalRecord(raw) !== null;
}

function readMessage(value: unknown): string {
  if (typeof value === 'string') return value;
  // Repeated fields are arrays of values. Binary fields are arrays of bytes;
  // never turn those into fabricated text. The original JSON stays in raw.
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').join('\n') : '';
}

export function parseSystemdJournalJsonLine(raw: string, lineNumber: number): LogEntry | null {
  const record = readJournalRecord(raw);
  if (!record) return null;

  const sourceTimestamp = String(record.__REALTIME_TIMESTAMP);
  const timestamp = new Date(Number(BigInt(sourceTimestamp) / 1_000n)).toISOString();
  const priority = asString(record.PRIORITY);
  const code = priority !== undefined && /^[0-7]$/u.test(priority) ? Number(priority) : undefined;
  const metadata: Record<string, LogMetadataValue> = { sourceTimestamp, bootId: String(record._BOOT_ID) };
  if (code !== undefined) metadata.priority = code;
  const unit = asString(record._SYSTEMD_UNIT) ?? asString(record._SYSTEMD_USER_UNIT);
  const identifier = asString(record.SYSLOG_IDENTIFIER);
  const transport = asString(record._TRANSPORT);
  const service = unit ?? identifier ?? (transport === 'kernel' ? 'kernel' : undefined);
  const hostname = asString(record._HOSTNAME);
  const cursor = asString(record.__CURSOR);
  const pid = asString(record._PID);
  if (unit !== undefined) metadata.unit = unit;
  if (service !== undefined) metadata.service = service;
  if (identifier !== undefined) metadata.identifier = identifier;
  if (hostname !== undefined) metadata.hostname = hostname;
  if (transport !== undefined) metadata.transport = transport;
  if (cursor !== undefined) metadata.cursor = cursor;
  if (pid !== undefined && decimal.test(pid)) metadata.pid = pid;

  return {
    format: SYSTEMD_JOURNAL_FORMAT,
    lineNumber,
    timestamp,
    level: code === undefined ? 'unknown' : priorities[code],
    message: readMessage(record.MESSAGE),
    metadata,
    raw,
  };
}

export const systemdJournalJsonParser: LogParser = {
  format: SYSTEMD_JOURNAL_FORMAT,
  parseLine: parseSystemdJournalJsonLine,
};
