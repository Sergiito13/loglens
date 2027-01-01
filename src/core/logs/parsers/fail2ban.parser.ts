import type { LogEntry, LogParser } from './types';

export const FAIL2BAN_FORMAT='fail2ban';
export const FAIL2BAN_NAME='Fail2ban';
export const fail2banCategories=['found','ban','unban','restore','reban','repeal','other'] as const;
export type Fail2banCategory=typeof fail2banCategories[number];
const header=/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}),(\d{3}) fail2ban(?:\.([a-zA-Z0-9_.-]{1,64}))?[ \t]*\[(\d{1,15})\]:[ \t]+(CRITICAL|ERROR|WARNING|NOTICE|INFO|DEBUG|TRACEDEBUG|HEAVYDEBUG)[ \t]+([^\r\n]+)$/u;
const found=/^\[([^\]\r\n]{1,128})\] Found (\S{1,256}) - (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})$/u;
const action=/^\[([^\]\r\n]{1,128})\] (Restore Ban|Repeal Ban|Reban|Unban|Ban) (\S{1,256})(?:, action '[^'\r\n]{1,128}')?$/u;
const actions:Record<string,Fail2banCategory>={'Ban':'ban','Unban':'unban','Restore Ban':'restore','Reban':'reban','Repeal Ban':'repeal'};
const wallTime=(value:string)=>{const date=new Date(value+'Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,-1)===value&&!value.startsWith('0000');};
const safe=(value:string)=>![...value].some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127);
export function parseFail2banLine(raw:string,lineNumber:number):LogEntry|null {
 if(raw.length>65536)return null;
 const h=header.exec(raw.replace(/^\uFEFF/u,'').trimEnd());if(!h)return null;
 const timestamp=h[1]+'T'+h[2]+'.'+h[3];
 if(!wallTime(timestamp))return null;
 const module=h[4]??'fail2ban', level=h[6], message=h[7];
 let jail:string|null=null,subject:string|null=null,sourceTime:string|null=null,category:Fail2banCategory='other';
 const f=module==='filter'&&level==='INFO'?found.exec(message):null;
 const a=module==='actions'&&level==='NOTICE'?action.exec(message):null;
 if(f&&safe(f[1])&&safe(f[2])&&wallTime(f[3].replace(' ','T')+'.000')){jail=f[1];subject=f[2];sourceTime=f[3];category='found';}
 if(a&&safe(a[1])&&safe(a[3])){jail=a[1];subject=a[3];category=actions[a[2]];}
 return {format:FAIL2BAN_FORMAT,lineNumber,timestamp,level,message,raw,metadata:{module,pid:h[5],category,jail,subject,sourceTime}};
}
export const fail2banParser:LogParser={format:FAIL2BAN_FORMAT,parseLine:parseFail2banLine};