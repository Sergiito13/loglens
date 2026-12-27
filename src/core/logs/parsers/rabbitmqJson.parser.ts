import type { LogEntry, LogParser } from './types';

export const RABBITMQ_JSON_FORMAT = 'rabbitmq-json';
export const RABBITMQ_JSON_NAME = 'RabbitMQ / JSON log';
export const RABBITMQ_LEVELS = ['DEBUG', 'INFO', 'NOTICE', 'WARNING', 'ERROR', 'CRITICAL', 'ALERT', 'EMERGENCY'] as const;
export type RabbitmqLevel = typeof RABBITMQ_LEVELS[number];
export const RABBITMQ_PID = /^<\d+\.\d+\.\d+>$/u;
export const MAX_RABBITMQ_GROUP_CHARS = 512;

const timestampPattern = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/u;
const brokerDomain = /^rabbitmq(?:\.[a-z][a-z0-9_]*)*$/u;
const brokerModule = /^rabbit(?:mq)?(?:_|$)/u;

function timestampOf(value: string): string | null {
  const match = timestampPattern.exec(value);
  if (!match || match[1].startsWith('0000')) return null;
  const local = match[1] + 'T' + match[2] + '.' + (match[3] ?? '').padEnd(3, '0').slice(0, 3);
  const localDate = new Date(local + 'Z');
  if (!Number.isFinite(localDate.getTime()) || localDate.toISOString() !== local + 'Z') return null;
  const offset = match[4];
  if (offset !== 'Z' && (Number(offset.slice(1, 3)) > 23 || Number(offset.slice(4)) > 59)) return null;
  const utc = new Date(local + offset);
  return Number.isFinite(utc.getTime()) && utc.getUTCFullYear() >= 1 && utc.getUTCFullYear() <= 9999 ? utc.toISOString() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function moduleFrom(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length !== 3 || typeof value[0] !== 'string' || typeof value[1] !== 'string' ||
      !Number.isSafeInteger(value[2]) || value[2] < 0) return undefined;
  return value[0];
}

export function isRabbitmqError(level: string) {
  return level === 'ERROR' || level === 'CRITICAL' || level === 'ALERT' || level === 'EMERGENCY';
}

/** The unmodified RabbitMQ formatter; source evidence also distinguishes it from generic Erlang JSON. */
export function parseRabbitmqJsonLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > 1024 * 1024) return null;
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let value: unknown;
  try { value = JSON.parse(line); } catch { return null; }
  if (!isRecord(value)) return null;
  const { time, level, msg, pid, domain, file, line: sourceLine, mfa } = value;
  if (typeof time !== 'string' || typeof level !== 'string' || typeof msg !== 'string' || typeof pid !== 'string' ||
      pid.length > 64 || !RABBITMQ_PID.test(pid)) return null;
  const timestamp = timestampOf(time);
  const normalized = level.toUpperCase() as RabbitmqLevel;
  if (!timestamp || !RABBITMQ_LEVELS.includes(normalized) || level !== level.toLowerCase()) return null;
  const module = moduleFrom(mfa);
  const metadata: LogEntry['metadata'] = { sourceTimestamp: time, severity: level, pid };
  if (typeof domain === 'string') metadata.domain = domain;
  if (typeof file === 'string') metadata.sourceFile = file;
  if (typeof sourceLine === 'number' && Number.isSafeInteger(sourceLine) && sourceLine >= 0) metadata.sourceLine = sourceLine;
  if (module !== undefined && Array.isArray(mfa)) {
    metadata.module = module;
    metadata.mfa = module + ':' + mfa[1] + '/' + mfa[2];
  }
  return { format: RABBITMQ_JSON_FORMAT, lineNumber, timestamp, level: normalized, message: msg, raw, metadata };
}

export function hasRabbitmqEvidence(entry: LogEntry): boolean {
  const { domain, module, sourceFile } = entry.metadata;
  return (typeof domain === 'string' && brokerDomain.test(domain)) ||
    (typeof module === 'string' && brokerModule.test(module)) ||
    (typeof sourceFile === 'string' && /(?:^|[\\/])rabbit(?:mq)?(?:_[a-z0-9_]+)?\.erl$/u.test(sourceFile));
}

export const rabbitmqJsonParser: LogParser = { format: RABBITMQ_JSON_FORMAT, parseLine: parseRabbitmqJsonLine };
