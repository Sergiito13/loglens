import type { LogEntry, LogParser } from './types';
import { readSyslog } from './syslogSyntax';

export const FORTIGATE_TRAFFIC_FORMAT = 'fortigate-traffic';
export const FORTIGATE_TRAFFIC_NAME = 'FortiGate / FortiOS Traffic';
export const FORTIGATE_CATEGORIES = ['allowed','denied','started','terminated','failed','unknown'] as const;
export type FortigateCategory = typeof FORTIGATE_CATEGORIES[number];
const MAX_LINE = 64 * 1024, MAX_FIELDS = 256, MAX_TEXT = 256;
const MAX_UINT64 = 18446744073709551615n;
const whitespace = (c: string | undefined) => c === ' ' || c === '\t';

function envelope(raw: string): string | null {
  if (raw.length > MAX_LINE || raw.includes('\r') || raw.includes('\n') || raw.includes('\0')) return null;
  const line = raw.replace(/^\uFEFF/u, '').trim();
  const sys = readSyslog(line);
  if (sys) return sys.message.trim();
  const pri = /^<(\d{1,3})>/u.exec(line);
  if (pri && Number(pri[1]) > 191) return null;
  return pri ? line.slice(pri[0].length).trimStart() : line;
}

/** One bounded linear scan. Retain all lexical keys to reject duplicates. Quoted
 * values permit spaces, escaped quotes/backslashes; unknown escapes are preserved. */
export function readFortigateFields(raw: string): Map<string,string> | null {
  const line = envelope(raw);
  if (line === null || !line.includes('type=') || !line.includes('logid=')) return null;
  const fields = new Map<string,string>();
  let pos = 0;
  const keyPattern = /[a-zA-Z][a-zA-Z0-9_.-]{0,63}=/y;
  while (pos < line.length) {
    while (whitespace(line[pos])) pos++;
    if (pos === line.length) break;
    keyPattern.lastIndex = pos;
    const match = keyPattern.exec(line);
    if (!match || fields.size >= MAX_FIELDS) return null;
    const key = match[0].slice(0,-1);
    if (fields.has(key)) return null;
    pos = keyPattern.lastIndex;
    let value: string;
    if (line[pos] === '"') {
      pos++;
      const parts: string[] = [];
      let start = pos, closed = false;
      while (pos < line.length) {
        const c = line[pos++];
        if (c === '"') { parts.push(line.slice(start,pos-1)); closed = true; break; }
        if (c === '\\') {
          parts.push(line.slice(start,pos-1));
          const next = line[pos++];
          if (next === undefined) return null;
          parts.push(next === '"' || next === '\\' ? next : '\\'+next);
          start = pos;
        }
      }
      if (!closed || (pos < line.length && !whitespace(line[pos]))) return null;
      value = parts.join('');
    } else {
      const start = pos;
      while (pos < line.length && !whitespace(line[pos])) pos++;
      value = line.slice(start,pos);
      if (!value || value.includes('"')) return null;
    }
    fields.set(key,value);
  }
  return fields;
}
function identity(fields: Map<string,string> | null): fields is Map<string,string> {
  return !!fields && fields.get('type') === 'traffic' && /^\d{10}$/u.test(fields.get('logid') ?? '') &&
    /^[a-z0-9-]{1,48}$/u.test(fields.get('subtype') ?? '');
}
export function isFortigateTrafficCandidate(raw: string): boolean {
  return identity(readFortigateFields(raw));
}
const text = (value: string | undefined, max = MAX_TEXT): string | null =>
  value && value.length <= max && ![...value].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127) ? value : null;
const uint64 = (value: string | undefined): string | null => {
  if (!value || !/^\d{1,20}$/u.test(value)) return null;
  const n = BigInt(value);
  return n <= MAX_UINT64 ? n.toString() : null;
};
const uint = (value: string | undefined, max: number): number | null => {
  const n = uint64(value);
  return n !== null && BigInt(n) <= BigInt(max) ? Number(n) : null;
};
const ipv4 = (value: string) => {
  const parts = value.split('.');
  return parts.length === 4 && parts.every(p => /^(?:0|[1-9]\d{0,2})$/u.test(p) && Number(p) <= 255);
};
function address(raw: string | undefined): string | null {
  const value = text(raw,45);
  if (!value) return null;
  if (ipv4(value)) return value;
  if (!value.includes(':')) return null;
  let ip = value;
  if (ip.includes('.')) {
    const index = ip.lastIndexOf(':');
    if (!ipv4(ip.slice(index+1))) return null;
    ip = ip.slice(0,index+1)+'0:0';
  }
  if (!/^[\da-f:]+$/iu.test(ip) || ip.includes(':::')) return null;
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const groups = halves.flatMap(part => part === '' ? [] : part.split(':'));
  return groups.every(g => /^[\da-f]{1,4}$/iu.test(g)) && (halves.length === 2 ? groups.length < 8 : groups.length === 8) ? value : null;
}
function timeOf(fields: Map<string,string>) {
  const eventtime = text(fields.get('eventtime'),20);
  // FortiOS raw examples specify Unix seconds or 19-digit nanoseconds.
  // Never round an eventtime via Number before dividing, or guess milliseconds.
  if (eventtime && /^(?:\d{1,10}|\d{19})$/u.test(eventtime)) {
    const n = BigInt(eventtime);
    const ms = eventtime.length === 19 ? n/1000000n : n*1000n;
    const date = new Date(Number(ms));
    if (Number.isFinite(date.getTime()) && date.getUTCFullYear() > 0 && date.getUTCFullYear() < 10000)
      return { timestamp: date.toISOString(), absoluteTime: true, timeSource: 'eventtime' };
  }
  const date = fields.get('date'), time = fields.get('time'), zone = fields.get('tz');
  const wall = date && time ? date+'T'+time : '';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/u.test(wall)) return {timestamp:null,absoluteTime:false,timeSource:null};
  const parsed = new Date(wall+'Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,19) !== wall || wall.startsWith('0000-'))
    return {timestamp:null,absoluteTime:false,timeSource:null};
  if (zone === undefined || zone === '' || zone === '-0000') return {timestamp:wall,absoluteTime:false,timeSource:'wall'};
  if (!/^[+-]\d{4}$/u.test(zone) || Number(zone.slice(1,3))>23 || Number(zone.slice(3))>59)
    return {timestamp:null,absoluteTime:false,timeSource:null};
  const utc = new Date(wall+zone.slice(0,3)+':'+zone.slice(3));
  return Number.isFinite(utc.getTime()) && utc.getUTCFullYear()>0 && utc.getUTCFullYear()<10000
    ? {timestamp:utc.toISOString(),absoluteTime:true,timeSource:'date/time/tz'}
    : {timestamp:null,absoluteTime:false,timeSource:null};
}
export function fortigateCategory(action: string|null): FortigateCategory {
  if (action === 'deny') return 'denied';
  if (action === 'accept' || action === 'close' || action === 'timeout') return 'allowed';
  if (action === 'start') return 'started';
  if (action === 'client-rst' || action === 'server-rst') return 'terminated';
  if (action === 'ip-conn' || action === 'dns') return 'failed';
  return 'unknown';
}
const levels = new Set(['emergency','alert','critical','error','warning','notice','information','debug']);
const protocols: Record<number,string> = {1:'ICMP',6:'TCP',17:'UDP',47:'GRE',50:'ESP',51:'AH',58:'ICMPv6'};
export function parseFortigateTrafficLine(raw: string, lineNumber: number): LogEntry | null {
  const fields = readFortigateFields(raw);
  if (!identity(fields)) return null;
  const get = (key: string) => text(fields.get(key));
  const action = get('action'), category = fortigateCategory(action), severity = get('level');
  const proto = uint(fields.get('proto'),255), policyId = uint64(fields.get('policyid'));
  const vdom = get('vd'), policyName = get('policyname'), policyType = get('policytype');
  const policy = policyId === null && policyName === null ? null :
    [vdom,policyId,policyName].filter(v=>v!==null).join(' · ');
  const source = address(fields.get('srcip')), destination = address(fields.get('dstip'));
  const service = get('service'), subtype = get('subtype');
  const {timestamp,absoluteTime,timeSource} = timeOf(fields);
  return {format:FORTIGATE_TRAFFIC_FORMAT,lineNumber,raw,timestamp,
    level:severity && levels.has(severity) ? severity : 'unknown',
    message: [action ?? 'Sin acción',service,source,destination].filter(Boolean).join(' · '),
    metadata:{action,category,severity,subtype,logid:fields.get('logid')!,vdom,
      eventtime:get('eventtime'),sourceDate:get('date'),sourceTime:get('time'),timezone:get('tz'),absoluteTime,timeSource,
      policyId,policyName,policyType,policy,service,source,destination,
      srcport:uint(fields.get('srcport'),65535),dstport:uint(fields.get('dstport'),65535),
      srcintf:get('srcintf'),dstintf:get('dstintf'),protocol:proto===null?null:protocols[proto] ? proto+' · '+protocols[proto] : String(proto),
      sessionId:uint64(fields.get('sessionid')),duration:uint(fields.get('duration'),Number.MAX_SAFE_INTEGER),
      sentBytes:uint64(fields.get('sentbyte')),receivedBytes:uint64(fields.get('rcvdbyte')),
      sentPackets:uint64(fields.get('sentpkt')),receivedPackets:uint64(fields.get('rcvdpkt')),
      utmAction:get('utmaction'),nat:get('trandisp'),
    }};
}
export const fortigateTrafficParser:LogParser = {format:FORTIGATE_TRAFFIC_FORMAT,parseLine:parseFortigateTrafficLine};
