import type { LogEntry, LogParser } from './types';
import { readSyslog } from './syslogSyntax';

export const OPENSSH_FORMAT='openssh';
export const OPENSSH_NAME='OpenSSH (sshd)';
export type SshEvent='accepted'|'failed'|'invalid'|'closed'|'partial'|'postponed';
const daemon=/^sshd(?:-session|-auth)?$/u;
const iso=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?) ([!-~]{1,255}) (sshd(?:-session|-auth)?)(?:\[(\d{1,20})\])?: ?(.*)$/u;
interface Envelope { payload:string; sourceTime:string|null; timestamp:string|null; host:string|null; daemon:string; pid:string|null }
function envelope(raw:string):Envelope|null {
 if(raw.length>65536||/[\r\n]/u.test(raw)||raw.includes('\0'))return null;
 const line=raw.replace(/^\uFEFF/u,'').trimEnd();
 const sys=readSyslog(line);
 if(sys)return sys.app&&daemon.test(sys.app)?{payload:sys.message,sourceTime:sys.sourceTimestamp,timestamp:sys.timestamp,host:sys.host,daemon:sys.app,pid:sys.procId}:null;
 const date=iso.exec(line);
 if(date){
  const [,source,host,app,pid,payload]=date;
  const zoned=/(?:Z|[+-]\d{2}:\d{2})$/u.test(source);
  const normalized=readSyslog('<0>1 '+source+(zoned?'':'Z')+' '+host+' '+app+' - - - '+payload);
  if(!normalized)return null;
  return {payload,sourceTime:source,timestamp:zoned?normalized.timestamp:null,host,daemon:app,pid:pid??null};
 }
 return null;
}
const methodPattern='(?:password|publickey|keyboard-interactive(?:/[a-zA-Z0-9_-]{1,32})?|hostbased|gssapi-with-mic|none)';
const candidate=new RegExp('^(?:(?:Accepted|Failed|Partial|Postponed) '+methodPattern+'(?: |$)|Invalid user |Connection closed by )','u');
const auth=new RegExp('^(Accepted|Failed|Partial|Postponed) ('+methodPattern+') for (invalid user )?([^\\s]{1,128}) from ([^\\s]{1,45}) port (\\d{1,5}) ssh2(?:: .*)?$','u');
const invalid=/^Invalid user ([^\s]{1,128}) from ([^\s]{1,45}) port (\d{1,5})$/u;
const closed=/^Connection closed by (?:(user|authenticating user|invalid user) ([^\s]{1,128}) )?([^\s]{1,45}) port (\d{1,5})( \[preauth\])?$/u;
export function isOpenSshCandidate(raw:string){const e=envelope(raw);return !!e&&candidate.test(e.payload);}
function ipVersion(ip:string):4|6|null{
 if(/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/u.test(ip)&&ip.split('.').every(p=>Number(p)<=255))return 4;
 if(!ip.includes(':')||!/^[\da-f:.]+$/iu.test(ip))return null;
 try{new URL('http://['+ip+']/');return 6;}catch{return null;}
}
export function parseOpenSshLine(raw:string,lineNumber:number):LogEntry|null{
 const e=envelope(raw);if(!e)return null;
 let event:SshEvent;let method:string|null=null;let user:string|null;let source:string;let port:string;let invalidUser:boolean;let preauth:boolean;
 const marked=e.payload.endsWith(' [preauth]');
 const core=marked?e.payload.slice(0,-10):e.payload;
 const a=auth.exec(core),i=invalid.exec(core),c=closed.exec(e.payload);
 preauth=marked;
 if(a){event=a[1].toLowerCase() as SshEvent;method=a[2];invalidUser=Boolean(a[3]);[, , , ,user,source,port]=a;}
 else if(i){event='invalid';[,user,source,port]=i;invalidUser=true;}
 else if(c){event='closed';user=c[2]??null;source=c[3];port=c[4];invalidUser=c[1]==='invalid user';preauth=Boolean(c[5]);}
 else return null;
 const version=ipVersion(source),sourcePort=Number(port);
 if(!version||sourcePort>65535)return null;
 return {format:OPENSSH_FORMAT,lineNumber,raw,timestamp:e.timestamp,level:event,message:'OpenSSH '+event,
  metadata:{event,method,methodFamily:method?.split('/')[0]??null,user,source,sourcePort,ipVersion:version,invalidUser,preauth,sourceTime:e.sourceTime,host:e.host,daemon:e.daemon,pid:e.pid}};
}
export const opensshParser:LogParser={format:OPENSSH_FORMAT,parseLine:parseOpenSshLine};