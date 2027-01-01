import type { LogEntry, LogParseIssue, LogParser } from './types';

export const WINDOWS_DHCP_AUDIT_FORMAT = 'windows-dhcp-audit';
export const WINDOWS_DHCP_AUDIT_NAME = 'Windows DHCP Server Audit';
const columns = ['ID','Date','Time','Description','IP Address','Host Name','MAC Address','User Name','TransactionID','QResult','Probationtime','CorrelationID','Dhcid','VendorClass(Hex)','VendorClass(ASCII)','UserClass(Hex)','UserClass(ASCII)','RelayAgentInformation','DnsRegError'];
const keys = ['eventId','date','time','description','ipAddress','hostName','macAddress','userName','transactionId','qResult','probationtime','correlationId','dhcid','vendorClassHex','vendorClassAscii','userClassHex','userClassAscii','relayAgentInformation','dnsRegError'];
const title = /^\s*Microsoft DHCP Service Activity Log\s*$/iu;
const headerCandidate = /^\s*ID\s*,\s*Date\s*,/iu;
const legend = /^(?:Event ID\s+Meaning|ID\s+Meaning|[0-9]{1,2}\+?\s+\D.*|QResult\s+Meaning|QResult:.*|ProbationTime:.*|[0-9]{1,2}\s*[-:]\s+\D.*)$/iu;

function readCsv(raw: string): string[] | null {
  if (raw.length > 65536 || /[\r\n]/u.test(raw) || raw.includes(String.fromCharCode(0))) return null;
  const cells: string[] = [];
  let i = 0;
  while (i <= raw.length) {
    let value = '';
    if (raw[i] === '"') {
      i++;
      let closed = false;
      while (i < raw.length) {
        const c = raw[i++];
        if (c !== '"') value += c;
        else if (raw[i] === '"') { value += '"'; i++; }
        else { closed = true; break; }
      }
      if (!closed || (i < raw.length && raw[i] !== ',')) return null;
    } else {
      const end = raw.indexOf(',', i);
      const stop = end < 0 ? raw.length : end;
      value = raw.slice(i, stop);
      if (value.includes('"')) return null;
      i = stop;
    }
    cells.push(value);
    if (cells.length > columns.length) return null;
    if (i === raw.length) break;
    i++;
  }
  return cells;
}

function readHeader(raw: string): ReadonlyMap<string, number> | null {
  const values = readCsv(raw);
  if (!values || values.length < 8) return null;
  if (!values.every((v,i)=>v.trim().replace(/\.$/u,'').toLowerCase()===columns[i].toLowerCase())) return null;
  return new Map(keys.slice(0,values.length).map((key,i)=>[key,i]));
}
function ipv4(value:string) {
  const parts=value.split('.');
  return parts.length===4&&parts.every(p=>/^(?:0|[1-9]\d{0,2})$/u.test(p)&&Number(p)<=255);
}
function plausibleDate(value:string) {
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/u.exec(value);
  if(!m)return false;
  const a=Number(m[1]), b=Number(m[2]), y=Number(m[3]);
  if(m[3].length===4&&y===0)return false;
  // Validate both possible day/month orders without inferring locale or century.
  const possible=(month:number,day:number)=>month>=1&&month<=12&&day>=1&&day<=([31,29,31,30,31,30,31,31,30,31,30,31][month-1])&&
    (month!==2||day!==29||y%4===0&&(m[3].length===2||y%100!==0||y%400===0));
  return possible(a,b)||possible(b,a);
}
export function parseWindowsDhcpAuditRow(raw:string,lineNumber:number,fields:ReadonlyMap<string,number>):LogEntry|null {
  const cells=readCsv(raw.replace(/^\uFEFF/u,''));
  if(!cells||cells.length!==fields.size)return null;
  const metadata=Object.fromEntries([...fields].map(([key,index])=>[key,cells[index]?.trim()||null]));
  const {eventId,date,time,description,ipAddress}=metadata;
  if(!eventId||!/^\d{1,2}$/u.test(eventId)||!date||!plausibleDate(date)||!time||!/^(?:[01]?\d|2[0-3]):[0-5]\d:[0-5]\d$/u.test(time)||!description)return null;
  if(ipAddress&&!ipv4(ipAddress))return null;
  // Source fields are observations, not proof of client ownership. No UTC or century assumption.
  return {format:WINDOWS_DHCP_AUDIT_FORMAT,lineNumber,raw,timestamp:null,level:'DHCP audit',message:description,
    metadata:{...metadata,nativeEventId:eventId,eventId:String(Number(eventId)),sourceTime:date+' '+time}};
}

export function createWindowsDhcpFieldsState(){
  let fields:ReadonlyMap<string,number>|null=null;
  let preamble=false;
  return (raw:string)=>{
    const line=raw.replace(/^\uFEFF/u,'').trim();
    if(title.test(line)){fields=null;preamble=true;return {kind:'software' as const,fields};}
    if(headerCandidate.test(line)){fields=readHeader(line);preamble=false;return {kind:'fields' as const,fields};}
    return {kind:!line||(preamble&&(legend.test(line)||/^(?:[-=]+|Codes for QResult:|QResult:|Event ID:|Event ID\s+Description)$/iu.test(line)))?'ignored' as const:'record' as const,fields};
  };
}
type Result={kind:'ignored'}|{kind:'entry';entry:LogEntry}|{kind:'issue';issue:LogParseIssue};
export function createWindowsDhcpAuditReader(){
  const update=createWindowsDhcpFieldsState();
  return (raw:string,lineNumber:number):Result=>{
    const {kind,fields}=update(raw);
    const issue=():Result=>({kind:'issue',issue:{lineNumber,raw,reason:'Registro DHCP inválido o sin cabecera IPv4 compatible.'}});
    if(kind==='fields'&&!fields)return issue();
    if(kind!=='record')return {kind:'ignored'};
    const entry=fields&&parseWindowsDhcpAuditRow(raw,lineNumber,fields);
    return entry?{kind:'entry',entry}:issue();
  };
}
export const windowsDhcpAuditParser:LogParser={
  format:WINDOWS_DHCP_AUDIT_FORMAT,parseLine:()=>null,
  parseText(content){
    const reader=createWindowsDhcpAuditReader(), entries:LogEntry[]=[],issues:LogParseIssue[]=[];
    for(const [index,raw] of content.split(/\r\n|\n|\r/u).entries()){
      const result=reader(raw,index+1);
      if(result.kind==='entry')entries.push(result.entry);
      if(result.kind==='issue')issues.push(result.issue);
    }
    return {format:WINDOWS_DHCP_AUDIT_FORMAT,entries,issues,totalNonEmptyLines:entries.length+issues.length};
  }
};
export function countWindowsDhcpAuditMatches(lines:readonly string[]):number {
  const read=createWindowsDhcpAuditReader();
  let matched=0,ignored=0;
  for(const [i,line] of lines.entries()){
    const parsed=read(line,i+1);
    if(parsed.kind==='entry')matched++;
    if(parsed.kind==='ignored')ignored++;
  }
  return matched?matched+ignored:0;
}
