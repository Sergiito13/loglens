import type { LogEntry, LogMetadataValue, LogParser } from './types';

export const ELASTICSEARCH_SERVER_FORMAT = 'elasticsearch-server-json';
export const ELASTICSEARCH_SERVER_NAME = 'Elasticsearch Server JSON';
export const ELASTICSEARCH_LEVELS = ['FATAL', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as const;
const timestampPattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/u;
const MAX_LINE_CHARS = 1024 * 1024;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function utcTimestamp(source: string): string | null {
  const match = timestampPattern.exec(source);
  if (!match || match[1].startsWith('0000')) return null;
  const local = match[1] + '.' + (match[2] ?? '').padEnd(3, '0').slice(0, 3);
  const wall = new Date(local + 'Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString() !== local + 'Z') return null;
  const offset = match[3];
  if (offset !== 'Z' && (Number(offset.slice(1, 3)) > 23 || Number(offset.slice(4)) > 59)) return null;
  const utc = new Date(local + offset);
  return Number.isFinite(utc.getTime()) && utc.getUTCFullYear() >= 1 && utc.getUTCFullYear() <= 9999 ? utc.toISOString() : null;
}

export function isElasticsearchError(level: string): boolean {
  return level === 'ERROR' || level === 'FATAL';
}

const fields = {
  'ecs.version': 'ecsVersion',
  'service.name': 'service',
  'process.thread.name': 'thread',
  'elasticsearch.cluster.name': 'cluster',
  'elasticsearch.cluster.uuid': 'clusterUuid',
  'elasticsearch.node.name': 'node',
  'elasticsearch.node.id': 'nodeId',
  'log.logger': 'logger',
  'error.type': 'exceptionType',
  'error.message': 'exceptionMessage',
} as const;

/** Native ECSJsonLayout server events: dotted fields and exact dataset, never generic ECS. */
export function parseElasticsearchServerLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > MAX_LINE_CHARS) return null;
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let value: unknown;
  try { value = JSON.parse(line); } catch { return null; }
  if (!isObject(value) || value['event.dataset'] !== 'elasticsearch.server' ||
      typeof value['ecs.version'] !== 'string' || !value['ecs.version'] ||
      typeof value['@timestamp'] !== 'string' || typeof value['log.level'] !== 'string' ||
      typeof value['log.logger'] !== 'string' || !value['log.logger'] ||
      typeof value.message !== 'string') return null;
  const level = ELASTICSEARCH_LEVELS.find(candidate => candidate === value['log.level']);
  const timestamp = utcTimestamp(value['@timestamp']);
  if (!level || !timestamp) return null;
  const metadata: Record<string, LogMetadataValue> = {
    dataset: 'elasticsearch.server', sourceTimestamp: value['@timestamp'],
  };
  for (const [source, target] of Object.entries(fields)) {
    if (typeof value[source] === 'string') metadata[target] = value[source];
  }
  const stack = value['error.stack_trace'];
  if (typeof stack === 'string') metadata.stackTrace = stack;
  else if (Array.isArray(stack) && stack.every(frame => typeof frame === 'string')) metadata.stackTrace = stack.join('\n');
  return { format: ELASTICSEARCH_SERVER_FORMAT, lineNumber, timestamp, level, message: value.message, raw, metadata };
}
export const elasticsearchServerParser: LogParser = { format: ELASTICSEARCH_SERVER_FORMAT, parseLine: parseElasticsearchServerLine };
