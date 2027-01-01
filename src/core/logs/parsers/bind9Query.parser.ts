import type { LogEntry, LogParser } from './types';

export const BIND9_QUERY_FORMAT = 'bind9-query';
export const BIND9_QUERY_NAME = 'BIND 9 DNS queries';
const nativeTime = /^(\d{2})-([A-Z][a-z]{2})-(\d{4}) (\d{2}:\d{2}:\d{2})(\.\d{1,3})? +/u;
const isoTime = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})? +/u;
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const query = /^(?:queries: )?(?:info: )?client @0x[0-9a-f]{1,32} ([0-9a-f:.%]{1,80})#(\d{1,5}) \(([^\s()]{1,1024})\): (?:view ([^\s:]{1,128}): )?query: ([^\s()]{1,1024}) ([A-Z][A-Z0-9]{0,15}) ([A-Z][A-Z0-9-]{0,31}) ([+-]S?(?:E\(\d{1,3}\))?T?D?C?[VK]?) \(([0-9a-f:.%]{1,80})\)(?: \[ECS ([0-9a-f:.]+)\/(\d{1,3})\/(\d{1,3})\])?$/iu;
function ip(value: string): boolean {
  if (!value.includes(':')) return /^(?:\d{1,3}\.){3}\d{1,3}$/u.test(value) && value.split('.').every(p=>Number(p)<=255);
  const address = value.replace(/%\d{1,10}$/u,'');
  if (!/^[0-9a-f:.]+$/iu.test(address)) return false;
  try { return new URL('http://['+address+']/').hostname.startsWith('['); } catch { return false; }
}
function wallTimestamp(date:string, time:string, fraction:string, zone:string):string|null {
  const wall = date+'T'+time+fraction;
  if(date.startsWith('0000'))return null;
  const normalized = date+'T'+time+'.'+fraction.slice(1).padEnd(3,'0');
  const instant = new Date(normalized+'Z');
  if(!Number.isFinite(instant.getTime())||instant.toISOString().slice(0,-1)!==normalized)return null;
  if(!zone)return wall;
  if(zone!=='Z'&&(Number(zone.slice(1,3))>23||Number(zone.slice(-2))>59))return null;
  const offset=new Date(wall+zone);
  return Number.isFinite(offset.getTime()) ? offset.toISOString() : null;
}
export function parseBind9QueryLine(raw:string,lineNumber:number):LogEntry|null {
  if(raw.length>8192)return null;
  let message=raw.replace(/^\uFEFF/u,'').trimEnd(), timestamp:string|null=null, explicitZone=false;
  const native=nativeTime.exec(message), iso=isoTime.exec(message);
  if(native){
    const month=months.indexOf(native[2])+1;
    if(!month)return null;
    timestamp=wallTimestamp(native[3]+'-'+String(month).padStart(2,'0')+'-'+native[1],native[4],native[5]??'','');
    if(!timestamp)return null;
    message=message.slice(native[0].length);
  }else if(iso){
    explicitZone=Boolean(iso[4]);timestamp=wallTimestamp(iso[1],iso[2],iso[3]??'',iso[4]??'');
    if(!timestamp)return null;
    message=message.slice(iso[0].length);
  }
  const q=query.exec(message);
  if(!q||!ip(q[1])||Number(q[2])>65535||q[3]!==q[5]||!ip(q[9]))return null;
  // DNS names may contain quoted escape sequences; preserve presentation bytes.
  if([...q[5]].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)||q[6].toUpperCase()!==q[6]||q[7].toUpperCase()!==q[7]||q[8].toUpperCase()!==q[8])return null;
  if(q[10]){
    const max=q[10].includes(':')?128:32;
    if(!ip(q[10])||Number(q[11])>max||Number(q[12])>max)return null;
  }
  return {format:BIND9_QUERY_FORMAT,lineNumber,raw,timestamp,level:'INFO',message:'Consulta DNS '+q[5]+' '+q[7],
    metadata:{client:q[1],clientPort:Number(q[2]),domain:q[5],view:q[4]??null,recordClass:q[6],recordType:q[7],flags:q[8],destination:q[9],recursionDesired:q[8].startsWith('+'),tcp:q[8].includes('T'),ecs:q[10]?q[10]+'/'+q[11]+'/'+q[12]:null,explicitZone}};
}
export const bind9QueryParser:LogParser={format:BIND9_QUERY_FORMAT,parseLine:parseBind9QueryLine};
