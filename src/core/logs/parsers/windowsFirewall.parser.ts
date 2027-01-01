import type { LogEntry, LogParseIssue, LogParser } from './types';

export const WINDOWS_FIREWALL_FORMAT = 'windows-firewall';
export const WINDOWS_FIREWALL_NAME = 'Windows Firewall (pfirewall.log)';
const required = ['date','time','action','protocol','src-ip','dst-ip','src-port','dst-port'];
const actions = ['allow','drop','unknown'] as const;
export type WindowsFirewallAction = typeof actions[number];
export const windowsFirewallActions = actions;
export interface WindowsFirewallLayout { fields: ReadonlyMap<string,number> | null; timezone: 'local' | 'utc' | 'unknown' }
const initial = (): WindowsFirewallLayout => ({fields:null,timezone:'unknown'});
function readFields(raw:string):ReadonlyMap<string,number>|null {
  const values=raw.replace(/^#Fields:\s*/iu,'').trim().toLowerCase().split(/[ \t]+/u);
  if(raw.length>4096 || values.length>128 || values.some(v=>! /^[a-z][a-z0-9_-]{0,63}$/u.test(v))) return null;
  const fields=new Map(values.map((v,i)=>[v,i]));
  return fields.size===values.length && required.every(v=>fields.has(v)) ? fields : null;
}
const ipv4=(s:string)=>s.split('.').length===4&&s.split('.').every(p=>/^\d{1,3}$/u.test(p)&&Number(p)<=255);
function ip(s:string|null):string|null {
  if(!s)return null;
  if(ipv4(s))return s;
  if(!s.includes(':'))return null;
  let value=s.replace(/%\d{1,10}$/u,'');
  if(value.includes('.')) {
    const i=value.lastIndexOf(':');
    if(!ipv4(value.slice(i+1)))return null;
    value=value.slice(0,i+1)+'0:0';
  }
  if(!/^[a-f0-9:]+$/iu.test(value)||value.includes(':::'))return null;
  const chunks=value.split('::'), groups=chunks.flatMap(p=>p?p.split(':'):[]);
  return chunks.length<=2&&groups.every(g=>/^[a-f0-9]{1,4}$/iu.test(g))&&(chunks.length===2?groups.length<8:groups.length===8)?s:null;
}
const unsigned=(value:string|null,max=Number.MAX_SAFE_INTEGER):number|null=>value!==null&&/^\d{1,16}$/u.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)<=max?Number(value):null;
const token=(value:string|null):string|null=>value&&/^[a-z0-9_-]{1,32}$/iu.test(value)?value:null;
export function parseWindowsFirewallRow(raw:string,lineNumber:number,layout:WindowsFirewallLayout):LogEntry|null {
  const fields=layout.fields, clean=raw.trim();
  if(!fields||!clean||clean.startsWith('#')||clean.length>65536)return null;
  const values=clean.split(/[ \t]+/u,fields.size+1);
  if(values.length!==fields.size)return null;
  const get=(name:string)=>{const index=fields.get(name);return index===undefined||values[index]==='-'?null:values[index];};
  const wall=get('date')+'T'+get('time');
  if(!/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/u.test(wall))return null;
  const date=new Date(wall+'Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,19)!==wall)return null;
  const action=token(get('action')),protocol=token(get('protocol'));
  const source=ip(get('src-ip')),destination=ip(get('dst-ip'));
  if(!action||!protocol||!source||!destination)return null;
  const sourcePort=unsigned(get('src-port'),65535),destinationPort=unsigned(get('dst-port'),65535);
  if((get('src-port')!==null&&sourcePort===null)||(get('dst-port')!==null&&destinationPort===null))return null;
  const category:WindowsFirewallAction=action==='ALLOW'?'allow':action==='DROP'?'drop':'unknown';
  const path=token(get('path'));
  const direction=path==='SEND'||path==='RECEIVE'?path:null;
  return {format:WINDOWS_FIREWALL_FORMAT,lineNumber,raw,timestamp:wall+(layout.timezone==='utc'?'Z':''),level:category==='unknown'?'UNKNOWN':action,message:action+' '+protocol+' '+source+' > '+destination,
    metadata:{action,category,protocol,source,destination,sourcePort,destinationPort,size:unsigned(get('size')),
      direction,path,pid:unsigned(get('pid'),0xffffffff),tcpFlags:token(get('tcpflags')),tcpSyn:unsigned(get('tcpsyn'),0xffffffff),tcpAck:unsigned(get('tcpack'),0xffffffff),tcpWindow:unsigned(get('tcpwin'),65535),icmpType:unsigned(get('icmptype'),255),icmpCode:unsigned(get('icmpcode'),255),timezone:layout.timezone}};
}
type Result={kind:'entry';entry:LogEntry}|{kind:'ignored'}|{kind:'issue';issue:LogParseIssue};
export function createWindowsFirewallLineReader(){
  let layout=initial(), foreign=false;
  const read=(raw:string,lineNumber:number):Result=>{
    const clean=raw.replace(/^\uFEFF/u,'').trim();
    const issue=(reason:string):Result=>({kind:'issue',issue:{lineNumber,raw,reason}});
    if(/^#Software:/iu.test(clean)){
      foreign=!/^#Software:\s*Microsoft Windows Firewall(?:\s+[\d.]+)?$/iu.test(clean);
      layout=initial();return {kind:'ignored'};
    }
    if(/^#Time Format:/iu.test(clean)){
      layout={...layout,timezone:/^#Time Format:\s*Local$/iu.test(clean)?'local':/^#Time Format:\s*(?:UTC|GMT)$/iu.test(clean)?'utc':'unknown'};
      return {kind:'ignored'};
    }
    if(/^#Fields:/iu.test(clean)){
      layout={...layout,fields:foreign?null:readFields(clean)};
      return layout.fields?{kind:'ignored'}:issue('Declaración #Fields de Windows Firewall incompatible.');
    }
    if(!clean||clean.startsWith('#'))return {kind:'ignored'};
    const entry=parseWindowsFirewallRow(clean,lineNumber,layout);
    return entry?{kind:'entry',entry}:issue('Registro de Windows Firewall inválido o sin esquema.');
  };
  return Object.assign(read,{layout:()=>layout});
}
export const windowsFirewallParser:LogParser={format:WINDOWS_FIREWALL_FORMAT,parseLine:()=>null,
  parseText(content){const read=createWindowsFirewallLineReader(),entries:LogEntry[]=[],issues:LogParseIssue[]=[];
    for(const [i,line] of content.split(/\r\n|\n|\r/u).entries()) {const result=read(line,i+1);if(result.kind==='entry')entries.push(result.entry);else if(result.kind==='issue')issues.push(result.issue);}
    return {format:WINDOWS_FIREWALL_FORMAT,entries,issues,totalNonEmptyLines:entries.length+issues.length};}
};
export function countWindowsFirewallMatches(lines:readonly string[]):number {
  const read=createWindowsFirewallLineReader();let entries=0, headers=0;
  for(const [i,line] of lines.entries()){
    const result=read(line,i+1);
    if(result.kind==='entry')entries++;
    else if(result.kind==='ignored'&&/^#(?:Software|Version|Time Format|Fields):/iu.test(line))headers++;
  }
  return entries>0?entries+headers:0;
}
