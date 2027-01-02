import type { LogEntry, LogParser } from './types';
import { readSyslog, type SyslogRecord } from './syslogSyntax';

export const POSTFIX_FORMAT = 'postfix-mail';
export const POSTFIX_NAME = 'Postfix Mail Log';
export const POSTFIX_CATEGORIES = {
  sent:'Envío sent registrado',
  deferred:'Diferido',
  bounced:'Rebotado',
  expired:'Expirado',
  rejected:'Rechazo NOQUEUE',
  rejectWarning:'Aviso de rechazo',
  warning:'Aviso',
  error:'Error registrado',
  other:'Otro registro',
} as const;
export type PostfixCategory = keyof typeof POSTFIX_CATEGORIES;
const daemons = new Set(['smtp','lmtp','smtpd','postscreen','qmgr','oqmgr','pickup','cleanup','bounce','defer','trace','error','retry','local','virtual','pipe','discard','master','anvil','tlsmgr','tlsproxy','scache','verify','trivial-rewrite','proxymap','postdrop','postsuper','postqueue','postmap','postfix-script','postlogd','dnsblog','smtps','showq','flush','spawn','qmqpd','postmulti','postlog']);
const priorityLevels = ['emergency','alert','critical','error','warning','notice','info','debug'];
const errorLevels = new Set(['error','fatal','panic','emergency','alert','critical']);
const iso = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?) ([!-~]{1,255}) (postfix(?:\/[A-Za-z0-9_.-]+){0,3})(?:\[(\d{1,10})\])?: ?(.*)$/u;
const padded = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 0([1-9]) (\d\d:\d\d:\d\d) /u;
function readEnvelope(raw: string): SyslogRecord | null {
  if (raw.length > 65536 || /[\r\n]/u.test(raw) || raw.includes(String.fromCharCode(0))) return null;
  const line = raw.replace(/^\uFEFF/u, '');
  const sys = readSyslog(line);
  if (sys) return sys;
  // postlogd uses a zero-padded day; preserve it rather than inventing a year/zone.
  const day = padded.exec(line);
  if (day) {
    const source = readSyslog(day[1]+'  '+day[2]+' '+day[3]+' '+line.slice(day[0].length));
    return source && { ...source, sourceTimestamp:day[0].trimEnd() };
  }
  const dated = iso.exec(line);
  if (!dated) return null;
  const [,source,host,app,pid,message] = dated;
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/u.test(source);
  const validated = readSyslog('<0>1 '+source+(zoned?'':'Z')+' '+host+' '+app+' '+(pid??'-')+' - - '+message);
  return validated && { ...validated, priority:null, sourceTimestamp:source, timestamp:zoned?validated.timestamp:null };
}
function processName(app: string | null): string | null {
  if (app === 'postfix') return 'postfix';
  if (!app || app.length>48 || !/^postfix(?:\/[A-Za-z0-9_.-]{1,24}){1,3}$/u.test(app)) return null;
  const process = app.slice('postfix/'.length);
  return daemons.has(process.split('/').at(-1)!) ? process : null;
}
function envelope(raw:string) {
  const row=readEnvelope(raw);
  if (!row || !row.message.trim()) return null;
  const process=processName(row.app);
  return process ? {row,process,daemon:process.split('/').at(-1)!} : null;
}
export function isPostfixCandidate(raw:string) {return envelope(raw)!==null;}

// Parse only the structured status field in the documented native order.
// A response quoted in the final parenthesis may itself contain a fake status.
const delivery = /^to=<[^>\r\n]{0,2048}>(?:, orig_to=<[^>\r\n]{0,2048}>)?, relay=([^,\r\n]{1,1024})(?:, conn_use=\d{1,10})?, delay=(-?\d{1,12}(?:\.\d{1,9})?), delays=-?\d{1,12}(?:\.\d{1,9})?\/-?\d{1,12}(?:\.\d{1,9})?\/-?\d{1,12}(?:\.\d{1,9})?\/-?\d{1,12}(?:\.\d{1,9})?(?:, tls=[^,\r\n]{1,1024})?, dsn=([245]\.\d{1,3}\.\d{1,3}), status=(sent|deferred|bounced) \(/u;
const queued = /^(NOQUEUE|[A-Za-z0-9]{5,64}): (.*)$/u;
const validId = (id: string) => /^[A-F0-9]{5,64}$/u.test(id) || (id.length >= 10 && /\d/u.test(id) && /[A-Za-z]/u.test(id));

export function parsePostfixLine(raw:string,lineNumber:number):LogEntry|null {
  const decoded=envelope(raw);
  if(!decoded)return null;
  const {row,process,daemon}=decoded;
  const nativeSeverity=/^(warning|error|fatal|panic|info): /u.exec(row.message)?.[1];
  const level=nativeSeverity??(row.priority===null?'unknown':priorityLevels[row.priority%8]);
  const mark=queued.exec(row.message);
  const queueId=mark&&mark[1]!=='NOQUEUE'&&validId(mark[1])?mark[1]:null;
  const noQueue=mark?.[1]==='NOQUEUE';
  const body=mark&& (queueId||noQueue)?mark[2]:'';
  const outgoing=Boolean(queueId) && ['smtp','lmtp','local','virtual','pipe','error','retry','discard','qmgr','oqmgr','cleanup','bounce','defer'].includes(daemon);
  const transfer=outgoing?delivery.exec(body):null;
  const expiration=queueId&&['qmgr','oqmgr'].includes(daemon)?/^from=<[^>\r\n]{0,2048}>, status=(expired|force-expired), returned to sender$/u.exec(body):null;
  const inbound=noQueue&&['smtpd','postscreen','cleanup'].includes(daemon);
  const category:PostfixCategory=transfer ? transfer[4] as 'sent'|'deferred'|'bounced' :
    expiration?'expired':
    inbound&&/^(?:reject|milter-reject): /u.test(body)?'rejected':
    inbound&&/^reject_warning: /u.test(body)?'rejectWarning':
    errorLevels.has(level)?'error':level==='warning'?'warning':'other';
  const procId=row.procId&&/^\d{1,10}$/u.test(row.procId)?row.procId:null;
  return {format:POSTFIX_FORMAT,lineNumber,raw,timestamp:row.timestamp,level,message:row.message,
    metadata:{category,postfixProcess:process,sourceTime:row.sourceTimestamp,host:row.host,procId,queueId,noQueue,
      deliveryStatus:transfer?transfer[4]:null,queueStatus:expiration?expiration[1]:null,dsn:transfer?transfer[3]:null,delay:transfer?Number(transfer[2]):null,relay:transfer?transfer[1]:null}};
}
export const postfixParser:LogParser={format:POSTFIX_FORMAT,parseLine:parsePostfixLine};
