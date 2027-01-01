import type { LogEntry, LogParser } from './types';
import { readSyslog } from './syslogSyntax';

export const UFW_FORMAT = 'ufw';
export const UFW_NAME = 'UFW Firewall';
export type UfwAction = 'block' | 'allow' | 'audit';
const prefix = /^(?:\[ *\d{1,20}(?:\.\d{1,9})?\] *)?\[UFW (BLOCK|ALLOW|AUDIT(?: INVALID)?|LIMIT BLOCK)\] +(?=IN=[^\s]* +OUT=[^\s]*(?: +|$))/u;
const iso = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?) ([!-~]{1,255}) kernel: ?(.*)$/u;
interface Envelope { payload: string; sourceTime: string | null; timestamp: string | null; host: string | null }
function envelope(raw: string): Envelope | null {
  if (raw.length > 65536 || /[\r\n]/u.test(raw) || raw.includes(String.fromCharCode(0))) return null;
  const line = raw.replace(/^\uFEFF/u, '').trim();
  const sys = readSyslog(line);
  if (sys) return sys.app==='kernel' ? {payload:sys.message,sourceTime:sys.sourceTimestamp,timestamp:sys.timestamp,host:sys.host} : null;
  const date = iso.exec(line);
  if (date) {
    const [, source, host, payload] = date;
    const zoned = /(?:Z|[+-]\d{2}:\d{2})$/u.test(source);
    // Reuse the strict calendar/offset validator. Appending Z to a wall time
    // only validates its fields, never establishes an observed UTC instant.
    const normalized = readSyslog('<0>1 '+source+(zoned?'':'Z')+' '+host+' kernel - - - '+payload);
    if (!normalized) return null;
    return {payload,sourceTime:source,timestamp:zoned?normalized.timestamp:null,host};
  }
  const bare = line.replace(/^kernel: ?/u,'');
  return prefix.test(bare) ? {payload:bare,sourceTime:null,timestamp:null,host:null} : null;
}
export function isUfwCandidate(raw:string) {
  const e=envelope(raw);
  return Boolean(e && prefix.test(e.payload));
}

function version(ip:string):4|6|null {
  if (ip.length>45) return null;
  if (/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/u.test(ip) && ip.split('.').every(part=>Number(part)<=255)) return 4;
  if (!ip.includes(':') || !/^[\da-f:.]+$/iu.test(ip)) return null;
  try { new URL('http://['+ip+']/'); return 6; } catch { return null; }
}
const uint=(value:string|undefined,max:number):number|null =>
  value!==undefined && /^\d{1,10}$/u.test(value) && Number(value)<=max ? Number(value) : null;
const interfaceName=(value:string|undefined)=>value!==undefined && /^(?:[A-Za-z0-9_.:@-]{1,64})?$/u.test(value);

export function parseUfwLine(raw:string,lineNumber:number):LogEntry|null {
  const e=envelope(raw);
  if (!e) return null;
  const mark=prefix.exec(e.payload);
  if (!mark) return null;
  const fields=new Map<string,string>();
  const tracked=new Set(['IN','OUT','SRC','DST','LEN','PROTO','SPT','DPT','MAC','TYPE','CODE']);
  // UDP logs may legitimately contain a second LEN (UDP length). Keep
  // the first observed IP packet length and do not conflate the two.
  for (const token of e.payload.slice(mark[0].length).trim().split(/ +/u)) {
    const match=/^([A-Z][A-Z0-9_]*)=([^\s]*)$/u.exec(token);
    if (!match || !tracked.has(match[1])) continue;
    if (fields.has(match[1])) { if(match[1]==='LEN')continue; return null; }
    fields.set(match[1],match[2]);
  }
  const source=fields.get('SRC'),destination=fields.get('DST'),protocol=fields.get('PROTO');
  const ipVersion=source?version(source):null;
  const inInterface=fields.get('IN'),outInterface=fields.get('OUT');
  const length=uint(fields.get('LEN'),0xffff_ffff);
  if (!source || !destination || !ipVersion || version(destination)!==ipVersion ||
    !protocol || !/^[A-Z0-9_-]{1,32}$/iu.test(protocol) ||
    !interfaceName(inInterface)||!interfaceName(outInterface)||length===null) return null;
  const sourcePort=uint(fields.get('SPT'),65535),destinationPort=uint(fields.get('DPT'),65535);
  if ((fields.has('SPT') && sourcePort===null)||(fields.has('DPT')&&destinationPort===null)) return null;
  if ((sourcePort===null)!==(destinationPort===null)) return null;
  const nativeAction=mark[1];
  const action:UfwAction=nativeAction.startsWith('AUDIT')?'audit':nativeAction==='ALLOW'?'allow':'block';
  const mac=fields.get('MAC')||null;
  if(mac && (mac.length>128 || !/^[0-9a-f:]+$/iu.test(mac))) return null;
  return {format:UFW_FORMAT,lineNumber,raw,timestamp:e.timestamp,level:action,
    message:'UFW '+nativeAction+' '+protocol,
    metadata:{action,nativeAction,sourceTime:e.sourceTime,host:e.host,ipVersion,source,destination,
      inInterface:inInterface||null,outInterface:outInterface||null,protocol,length,sourcePort,destinationPort,mac,
      icmpType:uint(fields.get('TYPE'),255),icmpCode:uint(fields.get('CODE'),255)}};
}
export const ufwParser:LogParser={format:UFW_FORMAT,parseLine:parseUfwLine};
