import type { LogEntry, LogParser } from './types';

export const CLOUDFLARE_HTTP_FORMAT = 'cloudflare-http';
export const CLOUDFLARE_HTTP_NAME = 'Cloudflare HTTP Requests';

const rfc3339 = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/u;
const unixNanos = /^\d{19}$/u;
const methodToken = /^[!#$%&'*+.^_a-zA-Z0-9|~-]+$/u;
const rayIdPattern = /^[a-fA-F0-9]{16}$/u;

function string(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function status(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599;
}

/**
 * JSON.parse rounds Unix nanoseconds. Recover only the last top-level timestamp
 * token (the same property chosen by JSON.parse), without matching nested keys
 * or strings containing key-like text. The JSON is already syntactically valid.
 */
function numericTimestampSource(line: string): string | undefined {
  const tokens = line.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]:,]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/gu);
  let depth = 0;
  let expectingKey = false;
  let readValue = false;
  let source: string | undefined;
  for (const [token] of tokens) {
    if (depth === 1 && readValue && token !== ':') {
      source = token;
      readValue = false;
    }
    if (token === '{' || token === '[') {
      depth++;
      if (depth === 1) expectingKey = true;
    } else if (token === '}' || token === ']') {
      depth--;
    } else if (depth === 1 && token === ',') {
      expectingKey = true;
    } else if (depth === 1 && expectingKey) {
      expectingKey = false;
      readValue = token === '"EdgeStartTimestamp"' ||
        (token.startsWith('"') && token.includes('\\') && JSON.parse(token) === 'EdgeStartTimestamp');
    }
  }
  return source;
}

function normalizedTimestamp(value: string) {
  if (unixNanos.test(value)) {
    const nanos = BigInt(value);
    const second = new Date(Number(nanos / 1_000_000_000n) * 1000).toISOString().slice(0, 19);
    return second + '.' + (nanos % 1_000_000_000n).toString().padStart(9, '0') + 'Z';
  }

  const match = rfc3339.exec(value);
  if (!match) return null;
  const [, local, fraction = '', offset] = match;
  const wallTime = new Date(local + 'Z');
  if (!Number.isFinite(wallTime.getTime()) || wallTime.toISOString().slice(0, 19) !== local) return null;
  const utc = new Date(local + offset);
  if (!Number.isFinite(utc.getTime()) || utc.getUTCFullYear() < 0 || utc.getUTCFullYear() > 9999) return null;
  return utc.toISOString().slice(0, 19) + fraction + 'Z';
}

function requestTarget(value: unknown, method: string): string | undefined {
  const target = string(value);
  if (target === '*' && method === 'OPTIONS') return target;
  if (!target?.startsWith('/') || /\s/u.test(target)) return undefined;
  for (let i = 0; i < target.length; i++) {
    const code = target.charCodeAt(i);
    if (code < 32 || code === 127) return undefined;
  }
  return target;
}

export function parseCloudflareHttpLine(raw: string, lineNumber: number): LogEntry | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }

  const method = string(obj.ClientRequestMethod);
  const host = string(obj.ClientRequestHost);
  const rayId = string(obj.RayID);
  const edgeStatus = obj.EdgeResponseStatus;
  if (!method || !methodToken.test(method) || !host || !/^[a-zA-Z0-9._:[\]-]+$/u.test(host) ||
      !rayId || !rayIdPattern.test(rayId) || !status(edgeStatus)) return null;

  const uri = requestTarget(obj.ClientRequestURI, method);
  const target = requestTarget(obj.ClientRequestPath, method) ?? uri;
  if (!target) return null;
  const path = target.split('?', 1)[0];
  const ts = obj.EdgeStartTimestamp;
  const sourceTimestamp = typeof ts === 'number' ? numericTimestampSource(line) : string(ts);
  const timestamp = sourceTimestamp && normalizedTimestamp(sourceTimestamp);
  if (!timestamp) return null;

  const originStatus = obj.OriginResponseStatus;
  const cacheStatus = string(obj.CacheCacheStatus);
  return {
    format: CLOUDFLARE_HTTP_FORMAT,
    lineNumber,
    timestamp,
    level: 'access',
    message: method + ' ' + (uri ?? path),
    raw,
    metadata: {
      method, host, path, rayId, edgeStatus, sourceTimestamp,
      ...(uri === undefined ? {} : { uri }),
      ...(originStatus === 0 || status(originStatus) ? { originStatus } : {}),
      ...(cacheStatus ? { cacheStatus } : {}),
    },
  };
}

export const cloudflareHttpParser: LogParser = {
  format: CLOUDFLARE_HTTP_FORMAT,
  parseLine: parseCloudflareHttpLine,
};
