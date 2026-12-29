import type { LogEntry, LogParseIssue, LogParser } from './types';

export const ZEEK_CONN_FORMAT = 'zeek-conn';
export const ZEEK_CONN_NAME = 'Zeek Conn.log';
const REQUIRED = ['ts','uid','id.orig_h','id.orig_p','id.resp_h','id.resp_p','proto'];
const IDENTITY = ['conn_state','history','missed_bytes','orig_pkts','resp_pkts'];
const MAX_LINE = 64 * 1024;
const MAX_FIELDS = 128;
const MAX_TEXT = 256;
type Data = Record<string, unknown>;
export type ZeekCategory = 'complete' | 'noReply' | 'rejected' | 'reset' | 'partial' | 'unknown';
export function zeekCategory(state: string | null): ZeekCategory {
  if (state === 'SF') return 'complete';
  if (state === 'S0') return 'noReply';
  if (state === 'REJ') return 'rejected';
  if (state === 'RSTO' || state === 'RSTR') return 'reset';
  if (state && ['S1','S2','S3','RSTOS0','RSTRH','SH','SHR','OTH'].includes(state)) return 'partial';
  return 'unknown';
}
export const ZEEK_CATEGORIES: readonly ZeekCategory[] = ['complete','noReply','rejected','reset','partial','unknown'];
export function isIncomplete(category: unknown): boolean {
  return category === 'noReply' || category === 'rejected' || category === 'reset' || category === 'partial';
}
function hasIdentity(keys: readonly string[]) {
  return REQUIRED.every(key => keys.includes(key)) && IDENTITY.some(key => keys.includes(key));
}
function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT && ![...value].some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127) ? value : null;
}
function decimal(value: unknown, ascii: boolean): number | null {
  if (ascii && typeof value === 'string' && /^[+-]?\d+(?:\.\d+)?$/u.test(value)) value = Number(value);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function unsigned(value: unknown, ascii: boolean, maximum = Number.MAX_SAFE_INTEGER): number | null {
  const number=decimal(value,ascii);
  return number!==null && Number.isSafeInteger(number) && number>=0 && number<=maximum ? number : null;
}
const isV4 = (value:string) => {
  const parts=value.split('.');
  return parts.length===4 && parts.every(p=>/^\d{1,3}$/u.test(p)&&Number(p)<=255);
};
function address(value: unknown): string | null {
  const host=text(value);
  if (!host) return null;
  if (isV4(host)) return host;
  if (!host.includes(':')) return null;
  let ip=host;
  if (ip.includes('.')) {
    const index=ip.lastIndexOf(':');
    if (!isV4(ip.slice(index+1))) return null;
    ip=ip.slice(0,index+1)+'0:0';
  }
  if (!/^[0-9a-f:]+$/iu.test(ip)||ip.includes(':::')) return null;
  const compressed=ip.split('::');
  if (compressed.length>2) return null;
  const groups=compressed.flatMap(part=>part?part.split(':'):[]);
  if (!groups.every(g=>/^[0-9a-f]{1,4}$/iu.test(g))) return null;
  return (compressed.length===2 ? groups.length<8 : groups.length===8) ? host : null;
}
function timestampOf(value: unknown, ascii: boolean): string | null {
  const seconds=decimal(value,ascii);
  if (seconds===null) return null;
  const date=new Date(Math.round(seconds*1000));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
export function zeekEndpoint(host: string, port: number): string {
  return host.includes(':') ? '['+host+']:'+port : host+':'+port;
}
function interpret(data: Data, raw: string, lineNumber: number, ascii: boolean): LogEntry | null {
  if (!hasIdentity(Object.keys(data))) return null;
  const timestamp=timestampOf(data.ts,ascii), uid=text(data.uid), proto=text(data.proto);
  const originHost=address(data['id.orig_h']), respHost=address(data['id.resp_h']);
  const originPort=unsigned(data['id.orig_p'],ascii,65535), respPort=unsigned(data['id.resp_p'],ascii,65535);
  if (!timestamp || !uid || !proto || !/^[a-z][a-z0-9_-]{0,31}$/iu.test(proto) || !originHost || !respHost || originPort===null || respPort===null) return null;
  const state=text(data.conn_state), service=text(data.service);
  const category=zeekCategory(state);
  const rawDuration=decimal(data.duration,ascii);
  const duration=rawDuration!==null && rawDuration>=0 && rawDuration<=Number.MAX_SAFE_INTEGER/1000 ? rawDuration : null;
  const origin=zeekEndpoint(originHost,originPort), responder=zeekEndpoint(respHost,respPort);
  return {
    format:ZEEK_CONN_FORMAT,lineNumber,timestamp,level:category==='unknown'?'Sin estado clasificable':state!,
    message:origin+' → '+responder+' ('+proto+')',raw,
    metadata:{
      uid,originHost,originPort,respHost,respPort,origin,responder,protocol:proto,service,state,
      category,duration,
      origBytes:unsigned(data.orig_bytes,ascii),respBytes:unsigned(data.resp_bytes,ascii),
      origPackets:unsigned(data.orig_pkts,ascii),respPackets:unsigned(data.resp_pkts,ascii),
      origIpBytes:unsigned(data.orig_ip_bytes,ascii),respIpBytes:unsigned(data.resp_ip_bytes,ascii),
      missedBytes:unsigned(data.missed_bytes,ascii),history:text(data.history),
    },
  };
}

export function parseZeekConnJson(raw: string,lineNumber: number): LogEntry | null {
  if (raw.length>MAX_LINE || !raw.trimStart().startsWith('{')) return null;
  try {
    const data:unknown=JSON.parse(raw.replace(/^\uFEFF/u,''));
    return data && typeof data==='object' && !Array.isArray(data) ? interpret(data as Data,raw,lineNumber,false) : null;
  } catch { return null; }
}

export interface ZeekLayout {
  mode: 'unset' | 'ascii' | 'json';
  separator: string;
  unset: string;
  empty: string;
  path: string | null;
  fields: readonly string[] | null;
  typesValid: boolean;
}
const initial = (): ZeekLayout => ({mode:'unset',separator:'\t',unset:'-',empty:'(empty)',path:null,fields:null,typesValid:true});
export const validZeekLayout = (layout:ZeekLayout) => layout.mode==='ascii' && layout.fields!==null && layout.typesValid && (layout.path===null || layout.path==='conn');
const unescape = (value:string) => value.replace(/\\x([0-9a-f]{2})/giu,(_,hex:string)=>String.fromCharCode(parseInt(hex,16)));
const typeFor: Record<string, string> = {ts:'time',uid:'string','id.orig_h':'addr','id.resp_h':'addr','id.orig_p':'port','id.resp_p':'port',proto:'enum',service:'string',conn_state:'string',duration:'interval',history:'string',orig_bytes:'count',resp_bytes:'count',orig_pkts:'count',resp_pkts:'count',orig_ip_bytes:'count',resp_ip_bytes:'count',missed_bytes:'count'};
function validTypes(fields:readonly string[], types:readonly string[]) {
  return types.length===fields.length && fields.every((field,index)=> !Object.prototype.hasOwnProperty.call(typeFor,field) || types[index]===typeFor[field] || (field==='proto' && types[index]==='string'));
}
export function parseZeekConnRow(raw:string,lineNumber:number,layout:ZeekLayout): LogEntry | null {
  if (raw.length>MAX_LINE || raw.startsWith('#')) return null;
  if (layout.mode !== 'ascii') return parseZeekConnJson(raw,lineNumber);
  if (!validZeekLayout(layout) || !layout.fields) return null;
  const cells=raw.split(layout.separator);
  if (cells.length!==layout.fields.length) return null;
  const data:Data=Object.create(null) as Data;
  for(let i=0;i<cells.length;i++) {
    const cell=cells[i];
    data[layout.fields[i]]=cell===layout.unset||cell===layout.empty ? null : unescape(cell);
  }
  return interpret(data,raw,lineNumber,true);
}
type Result = {kind:'entry';entry:LogEntry} | {kind:'ignored'} | {kind:'issue';issue:LogParseIssue};
export function createZeekConnLineReader() {
  let layout=initial();
  const read=(raw:string,lineNumber:number):Result=>{
    const clean=raw.replace(/^\uFEFF/u,'');
    const issue=(reason:string):Result=>({kind:'issue',issue:{lineNumber,raw,reason}});
    if (!clean.trim()) return {kind:'ignored'};
    if (clean.startsWith('#')) {
      if (layout.mode==='json') return issue('Cabecera ASCII en un archivo JSON de Zeek.');
      if (clean.length>MAX_LINE) { layout={...layout,mode:'ascii',fields:null}; return issue('Cabecera Zeek demasiado larga.'); }
      const separator=/^#separator +\\x([0-9a-f]{2})$/iu.exec(clean);
      if (clean.startsWith('#separator')) {
        const candidate=separator ? String.fromCharCode(parseInt(separator[1],16)) : '';
        layout={...initial(),mode:'ascii'};
        if (!candidate || candidate==='\n' || candidate==='\r' || candidate==='#' || candidate==='\0') {
          return issue('Separador ASCII de Zeek inválido.');
        }
        layout={...layout,separator:candidate};
        return {kind:'ignored'};
      }
      const [tag,...values]=clean.split(layout.separator);
      layout={...layout,mode:'ascii'};
      if (tag==='#path') layout={...layout,path:values.length===1 ? values[0] : '',fields:null};
      if (tag==='#unset_field' && values.length===1 && values[0]) layout={...layout,unset:values[0]};
      if (tag==='#empty_field' && values.length===1 && values[0]) layout={...layout,empty:values[0]};
      if (tag==='#fields') {
        const good=values.length<=MAX_FIELDS&&values.every(field=>/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/u.test(field))&&new Set(values).size===values.length&&hasIdentity(values)&&(layout.path===null||layout.path==='conn');
        layout={...layout,fields:good?values:null,typesValid:true};
        if (!good) return issue('Declaración #fields incompatible con Conn::Info.');
      }
      if (tag==='#types') {
        const good=!!layout.fields&&validTypes(layout.fields,values);
        layout={...layout,typesValid:good};
        if (!good) return issue('Declaración #types incompatible con Conn::Info.');
      }
      if (tag==='#close') layout={...layout,fields:null};
      return {kind:'ignored'};
    }
    const entry=parseZeekConnRow(clean,lineNumber,layout);
    if (!entry) return issue('Registro Zeek conn.log inválido o sin esquema.');
    if (layout.mode==='unset') layout={...layout,mode:'json'};
    return {kind:'entry',entry};
  };
  return Object.assign(read,{layout:()=>layout});
}
export const zeekConnParser:LogParser={
  format:ZEEK_CONN_FORMAT,
  parseLine:parseZeekConnJson,
  parseText(content) {
    const read=createZeekConnLineReader(),entries:LogEntry[]=[],issues:LogParseIssue[]=[];
    for (const [index,line] of content.split(/\r\n|\n|\r/u).entries()) {
      const result=read(line,index+1);
      if(result.kind==='entry')entries.push(result.entry);
      if(result.kind==='issue')issues.push(result.issue);
    }
    return {format:ZEEK_CONN_FORMAT,entries,issues,totalNonEmptyLines:entries.length+issues.length};
  },
};

export function countZeekConnMatches(lines:readonly string[], byteSampleTruncated=false):number {
  const read=createZeekConnLineReader();
  let matched=0,headers=0,validHeader=false;
  for (const [i,line] of lines.entries()) {
    const result=read(line,i+1);
    if (result.kind==='entry') matched++;
    else if(result.kind==='ignored' && line.startsWith('#'))headers++;
    const layout=read.layout();
    if(layout.path!==null&&layout.path!=='conn')return 0;
    if(validZeekLayout(layout)&&(result.kind==='entry'||line.startsWith('#types')))validHeader=true;
    if (byteSampleTruncated && i===lines.length-1 && result.kind==='issue') continue;
  }
  return matched + (validHeader ? headers : 0);
}
