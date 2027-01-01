import type { LogEntry, LogParser } from './types';
import { eveIp } from './suricataEve.parser';

export const MODSECURITY_FORMAT = 'modsecurity-v3-audit-json';
export const MODSECURITY_NAME = 'ModSecurity v3 Audit JSON';
const isRecord = (value:unknown): value is Record<string,unknown> => typeof value==='object' && value!==null && !Array.isArray(value);
const bounded = (value:unknown):value is string => typeof value==='string' && value.length>0 && value.length<=256 && !Array.from(value).some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127);
const port = (value:unknown):value is number => typeof value==='number' && Number.isInteger(value) && value>=0 && value<=65535;
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function wallTime(value:unknown):string|null {
  if(typeof value!=='string') return null;
  const m=/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) ([A-Z][a-z]{2}) +([0-9]{1,2}) (\d{2}:\d{2}:\d{2}) (\d{4})$/u.exec(value.trim());
  if(!m || !months.includes(m[2]) || m[5]==='0000')return null;
  const wall=m[5]+'-'+String(months.indexOf(m[2])+1).padStart(2,'0')+'-'+m[3].padStart(2,'0')+'T'+m[4];
  const date=new Date(wall+'Z');
  return Number.isFinite(date.getTime()) && date.toISOString()===wall+'.000Z' && weekdays[date.getUTCDay()]===m[1] ? wall:null;
}
export const ruleId=(value:unknown):value is string=>typeof value==='string' && /^(?:0|[1-9]\d{0,9})$/u.test(value);
export const modsecSeverity=(entry:LogEntry)=>String(entry.metadata.ruleSeverities??'').split(',').filter(Boolean);
export const modsecRules=(entry:LogEntry)=>String(entry.metadata.ruleIds??'').split(',').filter(Boolean);

/** The v3 serializer writes one transaction object per line. Never project
 * captured bodies, headers, URI, message text, match/data, or producer strings. */
export function parseModsecurityLine(raw:string,lineNumber:number):LogEntry|null {
  if(raw.length>1024*1024)return null;
  let value:unknown;
  try {value=JSON.parse(raw.replace(/^\uFEFF/u,''));}catch{return null;}
  if(!isRecord(value)||!isRecord(value.transaction))return null;
  const t=value.transaction, timestamp=wallTime(t.time_stamp);
  if(!timestamp || !bounded(t.unique_id) || !bounded(t.server_id) ||
     !bounded(t.client_ip) || !eveIp(t.client_ip) || !bounded(t.host_ip) || !eveIp(t.host_ip) ||
     !port(t.client_port) || !port(t.host_port))return null;
  const metadata:LogEntry['metadata']={uniqueId:t.unique_id,clientIp:t.client_ip,hostIp:t.host_ip,clientPort:t.client_port,hostPort:t.host_port};
  if(typeof t.is_interrupted==='boolean')metadata.interrupted=t.is_interrupted;
  if(isRecord(t.request) && typeof t.request.method==='string' && /^(?:GET|HEAD|POST|PUT|DELETE|CONNECT|OPTIONS|TRACE|PATCH)$/u.test(t.request.method)) metadata.method=t.request.method;
  if(isRecord(t.response) && typeof t.response.http_code==='number' && Number.isInteger(t.response.http_code) && t.response.http_code>=100 && t.response.http_code<=599)metadata.status=t.response.http_code;
  if(Array.isArray(t.messages)) {
    const ids=new Set<string>(), severities=new Set<string>();
    let messages=0;
    for(const item of t.messages) {
      if(!isRecord(item) || typeof item.message!=='string' || !isRecord(item.details))continue;
      messages++;
      if(ruleId(item.details.ruleId))ids.add(item.details.ruleId);
      if(typeof item.details.severity==='string' && /^[0-7]$/u.test(item.details.severity))severities.add(item.details.severity);
    }
    metadata.messageCount=messages;
    metadata.ruleIds=[...ids].join(',');
    metadata.ruleSeverities=[...severities].join(',');
  }
  const level=metadata.interrupted===true?'Interrupción registrada':Number(metadata.messageCount)>0?'Mensajes de regla':'Transacción';
  return {format:MODSECURITY_FORMAT,lineNumber,timestamp,level,message:level,raw,metadata};
}
export const modsecurityParser:LogParser={format:MODSECURITY_FORMAT,parseLine:parseModsecurityLine};
