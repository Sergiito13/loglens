import type { LogEntry, LogParser } from './types';

export const DOCKER_JSON_FORMAT = 'docker-json-file';
export const DOCKER_JSON_NAME = 'Docker JSON File';
const timestampPattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/u;

export function parseDockerJsonLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > 1024 * 1024) return null;
  let record: unknown;
  try { record = JSON.parse(raw.replace(/^\uFEFF/u, '')); } catch { return null; }
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const { log, stream, time } = record as Record<string, unknown>;
  if (typeof log !== 'string' || (stream !== 'stdout' && stream !== 'stderr') || typeof time !== 'string') return null;
  const match = timestampPattern.exec(time);
  if (!match || match[1].startsWith('0000')) return null;
  const millis = (match[2] ?? '').padEnd(3, '0').slice(0, 3);
  const timestamp = match[1] + '.' + millis + 'Z';
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== timestamp) return null;
  const message = log.endsWith('\n') ? log.slice(0, -1) : log;
  return { format: DOCKER_JSON_FORMAT, lineNumber, timestamp, level: stream, raw, message,
    metadata: { stream, sourceTimestamp: time, terminated: log.endsWith('\n'), multiline: /[\r\n]/u.test(message) } };
}

export const dockerJsonParser: LogParser = { format: DOCKER_JSON_FORMAT, parseLine: parseDockerJsonLine };
