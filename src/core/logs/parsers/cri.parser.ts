import type { LogEntry, LogParser } from './types';

export const CRI_FORMAT = 'kubernetes-cri';
export const CRI_NAME = 'Kubernetes CRI Logs';
const header = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2}) (stdout|stderr) (P|F)(?: (.*))?$/u;

export function parseCriLine(raw: string, lineNumber: number): LogEntry | null {
  const match = header.exec(raw.replace(/^\uFEFF/u, ''));
  if (!match || match[1].startsWith('0000')) return null;
  const [,wall,fraction='',offset,stream,tag,message=''] = match;
  const millis=fraction.padEnd(3,'0').slice(0,3);
  const local=wall+'.'+millis;
  const localDate=new Date(local+'Z');
  if (!Number.isFinite(localDate.getTime()) || localDate.toISOString().slice(0,-1)!==local) return null;
  if (offset!=='Z' && (Number(offset.slice(1,3))>23 || Number(offset.slice(4,6))>59)) return null;
  const date=new Date(local+offset);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear()<1 || date.getUTCFullYear()>9999) return null;
  return {format:CRI_FORMAT,lineNumber,timestamp:date.toISOString(),level:stream,message,raw,
    metadata:{stream,tag,sourceTimestamp:wall+(fraction?'.'+fraction:'')+offset,utcTimestampNano:date.toISOString().slice(0,19)+'.'+fraction.padEnd(9,'0')+'Z'}};
}
export const criParser: LogParser={format:CRI_FORMAT,parseLine:parseCriLine};
