import type { LogEntry, LogParser } from './types';

export const SQUID_FORMAT = 'squid-access';
export const SQUID_NAME = 'Squid Access (native)';
const resultParts = new Set(('HIT MISS DENIED TUNNEL ABORTED TIMEOUT NONE REFRESH IMS NEGATIVE MEM ' +
  'MODIFIED UNMODIFIED OFFLINE STALE INVALID FAIL REDIRECT NOFETCH IGNORED SWAPFAIL CLIENT ' +
  'CF ASYNC SHARED REPLY').split(' '));
const hierarchyParts = new Set(('NONE DIRECT SIBLING_HIT PARENT_HIT DEFAULT_PARENT SINGLE_PARENT FIRST_UP_PARENT ' +
  'NO_PARENT_DIRECT FIRST_PARENT_MISS CLOSEST_PARENT_MISS CLOSEST_PARENT CLOSEST_DIRECT NO_DIRECT_FAIL ' +
  'SOURCE_FASTEST ROUNDROBIN_PARENT CACHE_DIGEST_HIT CD_PARENT_HIT CD_SIBLING_HIT NO_CACHE_DIGEST_DIRECT ' +
  'CARP PINNED ORIGINAL_DST ANY_OLD_PARENT ANY_PARENT').split(' '));
const methods = new Set(('GET HEAD POST PUT DELETE TRACE OPTIONS CONNECT ICP_QUERY PURGE PROPFIND PROPPATCH ' +
  'MKCOL COPY MOVE LOCK UNLOCK PATCH REPORT ACL SEARCH MKACTIVITY CHECKOUT MERGE').split(' '));

function validAddress(ip: string): boolean {
  if (ip === '-') return true;
  if (ip.length > 45) return false;
  if (/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/u.test(ip)) {
    return ip.split('.').every(part => Number(part) <= 255);
  }
  if (!ip.includes(':') || !/^[\da-f:.]+$/iu.test(ip)) return false;
  try { new URL('http://[' + ip + ']/'); return true; } catch { return false; }
}

function exactUint(raw: string): number | null {
  if (!/^\d{1,16}$/u.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

function readTime(raw: string): string | null {
  const match = /^(\d{1,12})\.(\d{3})$/u.exec(raw);
  if (!match) return null;
  const seconds = Number(match[1]);
  if (seconds > 253402300799) return null;
  return new Date(seconds * 1000 + Number(match[2])).toISOString();
}

function validResult(tag: string): boolean {
  const components = tag.split('_').slice(1);
  return /^(?:TCP|UDP|NONE)(?:_[A-Z0-9]+){0,10}$/u.test(tag) && tag.length <= 64 &&
    (components.length === 0 || components.some(part => resultParts.has(part)));
}
function knownResult(tag: string): boolean {
  return validResult(tag) && tag.split('_').slice(1).every(part => resultParts.has(part));
}
function knownHierarchy(tag: string): boolean {
  return hierarchyParts.has(tag.replace(/^TIMEOUT_/u, '').replace(/^HIER_/u, ''));
}

export function squidStatusLabel(status: number): string {
  if (status === 0) return 'Sin código';
  return status >= 600 ? 'Código 6xx no estándar' : 'HTTP ' + Math.floor(status / 100) + 'xx';
}
export function squidHasTag(result: string, tag: string): boolean {
  return result.split('_').slice(1).includes(tag);
}

/** Native ten-field record only; ambiguous whitespace and custom/debug columns are not accepted. */
export function parseSquidLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > 65536) return null;
  for (let i=0;i<raw.length;i++) {
    const code=raw.charCodeAt(i);
    if ((code<32 && code!==9) || code===127) return null;
  }
  const tokens = raw.replace(/^\uFEFF/u, '').trim().split(/[ \t]+/u);
  if (tokens.length !== 10) return null;
  const [stamp, elapsed, client, resultCode, transferred, method, uri, ident, route, mediaType] = tokens;
  const timestamp = readTime(stamp), elapsedMs = exactUint(elapsed), bytes = exactUint(transferred);
  const result = /^([^/]+)\/(\d{3})$/u.exec(resultCode);
  const hierarchyMatch = /^([A-Z][A-Z_]{0,63})\/([^/]+)$/u.exec(route);
  if (timestamp === null || elapsedMs === null || bytes === null || !validAddress(client) ||
      !result || !validResult(result[1]) || !hierarchyMatch ||
      !(knownHierarchy(hierarchyMatch[1]) || /^(?:TIMEOUT_)?HIER_[A-Z_]+$/u.test(hierarchyMatch[1])) ||
      !/^(?:-|[!#$%&'*+.^_\x60|~A-Za-z0-9-]{1,32})$/u.test(method) ||
      uri.length > 8192 || ident.length > 256 || hierarchyMatch[2].length > 256 || mediaType.length > 256) return null;
  const status = Number(result[2]);
  if (status !== 0 && (status < 100 || status > 699)) return null;
  const resultTag = result[1];
  return { format: SQUID_FORMAT, lineNumber, raw, timestamp, level: squidStatusLabel(status),
    message: 'Squid ' + squidStatusLabel(status),
    metadata: { elapsedMs, client:client === '-' ? null : client, resultTag, status, bytes, method,
      uri, ident:ident === '-' ? null : ident, hierarchy:hierarchyMatch[1], peer:hierarchyMatch[2] === '-' ? null : hierarchyMatch[2],
      mediaType:mediaType === '-' ? null : mediaType } };
}

/** A closed projection: arbitrary token names can contain credentials or identifiers. */
export function squidSafeFields(entry: LogEntry) {
  const m = entry.metadata;
  const tag = String(m.resultTag), method = String(m.method), hierarchy = String(m.hierarchy);
  return { elapsedMs:m.elapsedMs, bytes:m.bytes, status:m.status,
    resultTag:knownResult(tag) ? tag : null, method:methods.has(method) ? method : null,
    hierarchy:knownHierarchy(hierarchy) ? hierarchy : null };
}

export const squidParser: LogParser = { format: SQUID_FORMAT, parseLine: parseSquidLine };
