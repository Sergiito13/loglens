import type { LogEntry, LogParser, LogParseIssue } from './types';
export const VPC_FORMAT='aws-vpc-flow';
export const VPC_NAME='AWS VPC Flow Logs';
export const VPC_HEADER='version account-id interface-id srcaddr dstaddr srcport dstport protocol packets bytes start end action log-status';
export const VPC_CATEGORIES=['ACCEPT','REJECT','NODATA','SKIPDATA'] as const;
export type VpcCategory=typeof VPC_CATEGORIES[number];
const clean=(line:string)=>line.replace(/^\uFEFF/u,'').trim();
export const isVpcHeader=(line:string)=>clean(line).split(/\s+/u).join(' ')===VPC_HEADER;
const v4=(s:string)=>{const a=s.split('.');return a.length===4&&a.every(x=>/^(?:0|[1-9]\d{0,2})$/u.test(x)&&Number(x)<=255);};
function ip(s:string){
 if(s==='-')return true;
 if(v4(s))return true;
 if(!s.includes(':')||s.includes(':::'))return false;
 let value=s;
 if(value.includes('.')){const i=value.lastIndexOf(':');if(!v4(value.slice(i+1)))return false;value=value.slice(0,i+1)+'0:0';}
 const parts=value.split('::');const groups=parts.flatMap(p=>p?p.split(':'):[]);
 return parts.length<=2&&groups.every(g=>/^[\da-f]{1,4}$/iu.test(g))&&(parts.length===2?groups.length<8:groups.length===8);
}
const decimal=(s:string,max:bigint)=>s==='-'||(/^\d{1,20}$/u.test(s)&&BigInt(s)<=max);
const optional=(s:string)=>s==='-'?null:s;
const uint64=18446744073709551615n;
const epoch=(s:string)=>s==='-'?null:new Date(Number(s)*1000).toISOString();
export function parseVpcFlow(raw:string,lineNumber:number):LogEntry|null{
 if(raw.length>4096)return null;
 const fields=clean(raw).split(/\s+/u);
 if(fields.length!==14)return null;
 const [version,account,interfaceId,source,destination,sport,dport,protocol,packets,bytes,start,end,action,status]=fields;
 if(version!=='2'||!/^\d{12}$|^unknown$|^-$/u.test(account)||!/^eni-[a-f0-9]{8,17}$/u.test(interfaceId)||!ip(source)||!ip(destination))return null;
 if(!decimal(sport,65535n)||!decimal(dport,65535n)||!decimal(protocol,255n)||!decimal(packets,uint64)||!decimal(bytes,uint64)||!decimal(start,253402300799n)||!decimal(end,253402300799n))return null;
 if(start!=='-'&&end!=='-'&&BigInt(start)>BigInt(end))return null;
 const quality=status==='NODATA'||status==='SKIPDATA';
 if(quality ? [source,destination,sport,dport,protocol,packets,bytes,action].some(x=>x!=='-') : status!=='OK'||!['ACCEPT','REJECT'].includes(action))return null;
 if(start==='-'||end==='-')return null;
 const category=quality?status:action;
 return {format:VPC_FORMAT,lineNumber,raw,timestamp:epoch(start),level:category,message:quality?status+' '+interfaceId:source+' → '+destination+' ('+action+')',metadata:{category,account:optional(account),interfaceId,source:optional(source),destination:optional(destination),sourcePort:optional(sport),destinationPort:optional(dport),protocol:optional(protocol),packets:optional(packets),bytes:optional(bytes),start:epoch(start),end:epoch(end),action:optional(action),status}};
}
type Result={kind:'entry';entry:LogEntry}|{kind:'ignored'}|{kind:'issue';issue:LogParseIssue};
export function readVpcLine(raw:string,lineNumber:number):Result{
 if(!clean(raw)||isVpcHeader(raw))return {kind:'ignored'};
 const entry=parseVpcFlow(raw,lineNumber);
 return entry?{kind:'entry',entry}:{kind:'issue',issue:{lineNumber,raw,reason:'Registro AWS VPC v2 inválido o formato no compatible.'}};
}
export const awsVpcFlowParser:LogParser={format:VPC_FORMAT,parseLine:parseVpcFlow,parseText(content){
 const entries:LogEntry[]=[],issues:LogParseIssue[]=[];
 for(const [index,raw] of content.split(/\r\n|\n|\r/u).entries()){const line=readVpcLine(raw,index+1);if(line.kind==='entry')entries.push(line.entry);if(line.kind==='issue')issues.push(line.issue);}
 return {format:VPC_FORMAT,entries,issues,totalNonEmptyLines:entries.length+issues.length};
}};
