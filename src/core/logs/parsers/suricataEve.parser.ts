import type { LogEntry, LogParser } from './types';

export const SURICATA_EVE_FORMAT = 'suricata-eve-json';
export const SURICATA_EVE_NAME = 'Suricata EVE JSON';
export const EVE_MAX_GROUP_CHARS = 512;
export const EVE_TYPES = ['alert','flow','netflow','http','dns','tls','fileinfo','anomaly','drop','stats','ssh','smtp','smb','dcerpc',
  'ftp','ftp_data','rdp','mqtt','quic','ike','tftp','http2','sip','snmp','dhcp','arp','rfb','bittorrent-dht','ntp','krb5','modbus',
  'dnp3','pgsql','ldap','pop3','websocket'] as const;
const eventTypes = new Set<string>(EVE_TYPES);
const U64_MAX = 18446744073709551615n;
const isRecord = (x:unknown):x is Record<string,unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const eveExactText = (value:string) => value.length > 0 && value.length <= EVE_MAX_GROUP_CHARS && !Array.from(value).some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127);
export const eveFlowId = (id:string) => /^(?:0|[1-9]\d{0,19})$/u.test(id) && BigInt(id) <= U64_MAX;
const text = (value:unknown):string|undefined => typeof value === 'string' && eveExactText(value) ? value : undefined;
const unsigned = (value:unknown,max=Number.MAX_SAFE_INTEGER):number|undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : undefined;

export function eveIp(value:string):boolean {
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/u.test(value)) return value.split('.').every(part=>Number(part)<=255);
  if (!value.includes(':') || !/^[0-9a-f:.]+$/iu.test(value) || value.length > 45) return false;
  try { return new URL('http://['+value+']/').hostname.startsWith('['); } catch { return false; }
}

/** JSON.parse rounds some uint64 values. Read only the original top-level numeric token for identity. */
function exactNumericFlow(raw:string):string|undefined {
  const tokens=/"(?:\\.|[^"\\])*"|[{}[\]]/gu;
  let depth=0, value:string|undefined, found=false;
  for (const token of raw.matchAll(tokens)) {
    if (token[0] === '{' || token[0] === '[') depth++;
    else if (token[0] === '}' || token[0] === ']') depth--;
    else if (depth===1 && token[0].startsWith('"') && JSON.parse(token[0]) === 'flow_id') {
      const after=raw.slice(token.index!+token[0].length);
      if (!/^\s*:/u.test(after)) continue;
      if (found) return undefined;
      found=true;
      const literal=/^\s*:\s*(\d{1,20})(?=\s*[,}])/u.exec(after)?.[1];
      if (literal && eveFlowId(literal)) value=literal;
    }
  }
  return value;
}

function utcDate(value:unknown):string|null {
  if(typeof value !== 'string') return null;
  const match=/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:?\d{2})$/u.exec(value);
  if(!match || match[1].startsWith('0000')) return null;
  const local=match[1]+'T'+match[2]+'.'+(match[3]??'').padEnd(3,'0').slice(0,3);
  const localDate=new Date(local+'Z');
  if(!Number.isFinite(localDate.getTime()) || localDate.toISOString() !== local+'Z') return null;
  const offset=match[4] === 'Z' ? 'Z' : match[4].replace(/^([+-]\d{2})(\d{2})$/u,'$1:$2');
  if(offset!=='Z'&&(Number(offset.slice(1,3))>23||Number(offset.slice(4))>59)) return null;
  const utc=new Date(local+offset);
  return Number.isFinite(utc.getTime()) && utc.getUTCFullYear()>=1 && utc.getUTCFullYear()<=9999 ? utc.toISOString():null;
}

export const isEveAlert=(entry:LogEntry)=>entry.metadata.eventType==='alert';
export function eveSeverityKey(entry:LogEntry):string {
  return typeof entry.metadata.severity==='number'?String(entry.metadata.severity):'unknown';
}
export function eveActionKey(entry:LogEntry):string {
  return typeof entry.metadata.action==='string'?entry.metadata.action:'unknown';
}
export function eveVerdictKey(entry:LogEntry):string {
  return typeof entry.metadata.verdict==='string'?entry.metadata.verdict:'unknown';
}
export const eveTemporalGroup=(entry:LogEntry):'critical'|'warn'|'other' =>
  isEveAlert(entry) ? entry.metadata.severity === 1 ? 'critical':'warn' : 'other';

/**
 * Native EVE envelope, not arbitrary event_type JSON. Network types require the
 * matching payload and valid observed network tuple (ARP/statistics are exceptions).
 * No payload or URL is acted upon; fields are bounded projections.
 */
export function parseSuricataEveLine(raw:string,lineNumber:number):LogEntry|null {
  if(raw.length>1024*1024) return null;
  const line=raw.trim();
  if(!line.startsWith('{')||!line.endsWith('}')) return null;
  let value:unknown;
  try { value=JSON.parse(line); } catch { return null; }
  if(!isRecord(value) || typeof value.event_type!=='string' || !eventTypes.has(value.event_type)) return null;
  const eventType=value.event_type, timestamp=utcDate(value.timestamp);
  const body=value[eventType];
  if(!timestamp || !isRecord(body)) return null;
  const srcIp=typeof value.src_ip==='string'&&eveIp(value.src_ip)?value.src_ip:undefined;
  const destIp=typeof value.dest_ip==='string'&&eveIp(value.dest_ip)?value.dest_ip:undefined;
  const protocol=typeof value.proto==='string'&&/^[A-Za-z0-9_-]{1,24}$/u.test(value.proto)?value.proto:undefined;
  const tuple=srcIp!==undefined&&destIp!==undefined&&protocol!==undefined;
  const flowId=typeof value.flow_id==='number'?exactNumericFlow(line):undefined;
  const alert=eventType==='alert' ? body : undefined;
  const signature=alert?text(alert.signature):undefined;
  const signatureId=alert?unsigned(alert.signature_id,4294967295):undefined;
  const severityRaw=alert?unsigned(alert.severity,255):undefined;
  const severity=severityRaw!==undefined&&severityRaw>0?severityRaw:undefined;
  if(eventType==='stats') {
    if(unsigned(body.uptime)===undefined || !['capture','decoder','flow','tcp','detect'].some(k=>isRecord(body[k]))) return null;
  } else if(eventType==='arp') {
    const mac=(v:unknown)=>typeof v==='string'&&/^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/iu.test(v);
    if(!mac(body.src_mac)||!mac(body.dest_mac)||!text(body.opcode)) return null;
  } else if(!tuple) return null;
  // Alerts require explicit native signature evidence, not merely a generic alert-shaped object.
  if(alert && signature===undefined && signatureId===undefined && severity===undefined) return null;

  const metadata:LogEntry['metadata']={eventType,sourceTimestamp:String(value.timestamp)};
  if(flowId!==undefined)metadata.flowId=flowId;
  if(srcIp)metadata.srcIp=srcIp;
  if(destIp)metadata.destIp=destIp;
  if(protocol)metadata.protocol=protocol;
  const srcPort=unsigned(value.src_port,65535), destPort=unsigned(value.dest_port,65535);
  if(srcPort!==undefined)metadata.srcPort=srcPort;
  if(destPort!==undefined)metadata.destPort=destPort;
  const appProtocol=text(value.app_proto);
  if(appProtocol) metadata.appProtocol=appProtocol;
  if(alert) {
    if(signature!==undefined)metadata.signature=signature;
    if(signatureId!==undefined)metadata.signatureId=signatureId;
    const gid=unsigned(alert.gid,4294967295);
    if(gid!==undefined)metadata.gid=gid;
    const category=text(alert.category);
    if(category)metadata.category=category;
    if(severity!==undefined)metadata.severity=severity;
    if(alert.action==='allowed'||alert.action==='blocked')metadata.action=alert.action;
    if(isRecord(value.verdict) && ['alert','pass','drop'].includes(String(value.verdict.action)) && typeof value.verdict.action==='string')metadata.verdict=value.verdict.action;
  }
  if(eventType==='flow') {
    for(const [key,field] of [['bytesToServer','bytes_toserver'],['bytesToClient','bytes_toclient'],['packetsToServer','pkts_toserver'],['packetsToClient','pkts_toclient']] as const){
      const count=unsigned(body[field]);if(count!==undefined)metadata[key]=count;
    }
    const state=text(body.state); if(state)metadata.flowState=state;
  }
  if(eventType==='anomaly') {
    const event=text(body.event);if(event)metadata.anomaly=event;
  }
  const level=alert?'EVE alerta'+(severity!==undefined?' (prioridad '+severity+')':' (sin prioridad)'):'EVE registro';
  const message=alert ? signature??'Alerta EVE (sin firma textual)' : eventType === 'anomaly' && metadata.anomaly ? String(metadata.anomaly) : 'Evento EVE: '+eventType;
  return {format:SURICATA_EVE_FORMAT,lineNumber,timestamp,level,message,raw,metadata};
}
export const suricataEveParser:LogParser={format:SURICATA_EVE_FORMAT,parseLine:parseSuricataEveLine};
