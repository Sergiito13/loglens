import type { LogEntry, LogMetadataValue, LogParser } from './types';

export const LINUX_AUDITD_FORMAT = 'linux-auditd';
export const LINUX_AUDITD_NAME = 'Linux Auditd';
export const AUDIT_RECORD_TYPE = /^[A-Z][A-Z0-9_]{0,63}$/u;
export const AUDIT_HOST = /^[A-Za-z0-9_.:@-]{1,253}$/u;
export const AUDIT_OUTCOMES = ['success', 'failure', 'mixed', 'unknown'] as const;
export type AuditOutcome = typeof AUDIT_OUTCOMES[number];

const envelope = /^(?:node=([A-Za-z0-9_.:@-]{1,253}) )?type=([A-Z][A-Z0-9_]{0,63}) msg=audit\((\d{1,12})\.(\d{3}):(\d{1,20})\):(?:[ \t](.*))?$/u;

/** Only scan complete fields; text inside quoted fields is not a top-level result. */
function fields(payload: string): Array<[string, string, string]> {
  const values: Array<[string, string, string]> = [];
  const tokens = /(?:^|[ \t])([A-Za-z0-9_]+)=(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^"' \t\r\n]+))(?=[ \t]|$)/gu;
  let previousEnd = 0;
  for (const match of payload.matchAll(tokens)) {
    if (payload.slice(previousEnd, match.index).trim()) break;
    values.push([match[1], match[2] ?? match[3] ?? match[4], match[2] !== undefined ? '"' : match[3] !== undefined ? "'" : '']);
    previousEnd = match.index + match[0].length;
  }
  return values;
}

function resultBits(payload: string, allowNested: boolean): number {
  let bits = 0;
  for (const [name, value, quote] of fields(payload.split('\x1d', 1)[0])) {
    if ((name === 'success' && value === 'yes') || (name === 'res' && value === 'success')) bits |= 1;
    if ((name === 'success' && value === 'no') || (name === 'res' && value === 'failed')) bits |= 2;
    if (allowNested && name === 'msg' && quote === "'") bits |= resultBits(value, false);
  }
  return bits;
}

export function outcomeFromBits(bits: number): AuditOutcome {
  return bits === 1 ? 'success' : bits === 2 ? 'failure' : bits === 3 ? 'mixed' : 'unknown';
}

const boundedField=(value:string)=>value.length>0&&value.length<=512&&!/[\r\n\t]/u.test(value);
export const auditAccountId=(value:string)=>/^(?:-1|0|[1-9]\d{0,9})$/u.test(value)&&Number(value)<=4294967295;
export function auditSyscallIdentity(arch:unknown,syscall:unknown){
  return typeof arch==='string'&&/^[a-fA-F0-9]{8}$/u.test(arch)&&typeof syscall==='string'&&/^(?:0|[1-9]\d{0,9})$/u.test(syscall)?
    arch+':'+syscall:null;
}
/** Native evidence only, no hex decoding, numeric syscall names, argv or credential extraction. */
function diagnosticFields(recordType:string,payload:string):Record<string,LogMetadataValue>{
  const metadata:Record<string,LogMetadataValue>={};
  const plain=payload.split('\x1d',1)[0];
  const tokens=fields(plain);
  const unique=(name:string)=>{
    const values=tokens.filter(([key])=>key===name).map(([,value])=>value);
    return values.length>0&&values.every(value=>value===values[0])&&boundedField(values[0])?values[0]:undefined;
  };
  if(recordType==='SYSCALL'){
    const success=tokens.filter(([key])=>key==='success').reduce((bits,[,v])=>bits|(v==='yes'?1:v==='no'?2:0),0);
    metadata.syscallOutcome=outcomeFromBits(success);
    for(const key of ['auid','uid']){const value=unique(key);if(value!==undefined&&auditAccountId(value))metadata[key]=value;}
    for(const key of ['exe','comm']){const value=unique(key);if(value!==undefined)metadata[key]=value;}
    const arch=unique('arch'), syscall=unique('syscall'), identity=auditSyscallIdentity(arch,syscall);
    if(identity){metadata.arch=arch!;metadata.syscall=syscall!;metadata.syscallIdentity=identity;}
  }
  if(recordType==='PATH'){const value=unique('name');if(value!==undefined&&value!=='(null)')metadata.pathName=value;}
  if(recordType==='AVC'){
    const decision=/^avc:[ \t]+(denied|granted)[ \t]+\{[^}\r\n]+\}(?:[ \t]|$)/u.exec(plain)?.[1];
    if(decision)metadata.avcDecision=decision;
  }
  return metadata;
}
export function parseLinuxAuditdLine(raw: string, lineNumber: number): LogEntry | null {
  if (raw.length > 1024 * 1024) return null;
  const match = envelope.exec(raw.trim());
  if (!match) return null;
  const [, host, recordType, seconds, fraction, serial, payload = ''] = match;
  const numericTime = Number(seconds) * 1000 + Number(fraction);
  if (!Number.isSafeInteger(numericTime) || numericTime > 253402300799999) return null;
  const timestamp = new Date(numericTime).toISOString();
  const auditId = `${seconds}.${fraction}:${serial}`;
  const eventKey = JSON.stringify([host ?? null, auditId]);
  const bits = resultBits(payload, /^(?:USER_|CRED_)/u.test(recordType));
  return {
    format: LINUX_AUDITD_FORMAT, lineNumber, timestamp, level: 'Sin nivel',
    message: payload, raw,
    metadata: { recordType, auditId, eventKey, host: host ?? null, outcome: outcomeFromBits(bits), resultBits: bits, ...diagnosticFields(recordType,payload) },
  };
}

export const linuxAuditdParser: LogParser = { format: LINUX_AUDITD_FORMAT, parseLine: parseLinuxAuditdLine };
