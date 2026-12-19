import { readTraefikAccess, TRAEFIK_ACCESS_FORMAT, traefikCounter, traefikStatus } from './traefikAccessSyntax';
import type { LogEntry, LogParser } from './types';

function name(value: unknown): string | undefined {
  return typeof value === 'string' && value && value === value.trim() && !/[\r\n]/u.test(value) && value.length <= 256 ? value : undefined;
}

export function parseTraefikAccessLine(raw: string, lineNumber: number): LogEntry | null {
  const match = readTraefikAccess(raw);
  if (!match) return null;
  const { fields, timestamp } = match;
  const { RequestMethod: method, RequestPath: target, DownstreamStatus: downstreamStatus } = fields;
  const path = target.split('?', 1)[0].slice(0, 2048);
  const { Duration, OriginDuration, OriginStatus: originStatus, RetryAttempts } = fields;
  const router = name(fields.RouterName);
  const service = name(fields.ServiceName);
  return {
    format: TRAEFIK_ACCESS_FORMAT, lineNumber, timestamp, level: 'access',
    message: method + ' ' + path, raw,
    metadata: {
      method, path, downstreamStatus,
      ...(router === undefined ? {} : { router }),
      ...(service === undefined ? {} : { service }),
      ...(originStatus === 0 || traefikStatus(originStatus) ? { originStatus } : {}),
      ...(traefikCounter(Duration) ? { durationMs: Duration / 1e6 } : {}),
      ...(traefikCounter(OriginDuration) ? { originDurationMs: OriginDuration / 1e6 } : {}),
      ...(traefikCounter(RetryAttempts) ? { retries: RetryAttempts } : {}),
    },
  };
}

export const traefikAccessParser: LogParser = {
  format: TRAEFIK_ACCESS_FORMAT,
  parseLine: parseTraefikAccessLine,
};
