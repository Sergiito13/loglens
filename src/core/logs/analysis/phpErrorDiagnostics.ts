import { isPhpError, PHP_ERROR_LEVELS } from '../parsers/phpError.parser';
import type { LogEntry } from '../parsers/types';

type Group = { key: string; count: number; errors: number; warnings: number; firstLine: number };
type Location = Group & { file: string; sourceLine: number };
type Incident = Group & { level: string; message: string };
const MAX_GROUPS = 500, MAX_VISIBLE = 8;
const validFile = (file: unknown): file is string =>
  typeof file === 'string' && file.length > 0 && file.length <= 512 && !/[\r\n\t]/u.test(file);
const validSourceLine = (line: unknown): line is number =>
  typeof line === 'number' && Number.isSafeInteger(line) && line >= 0 && line <= 9999999999;
export function phpLocationKey(entry: LogEntry) {
  const { sourceFile, sourceLine } = entry.metadata;
  return validFile(sourceFile) && validSourceLine(sourceLine) ? JSON.stringify([sourceFile,sourceLine]) : null;
}
export function acceptsPhpLocation(value: string) {
  if (value.length > 3100) return false;
  try {
    const parts: unknown = JSON.parse(value);
    return Array.isArray(parts) && parts.length === 2 && validFile(parts[0]) && validSourceLine(parts[1]) && JSON.stringify(parts) === value;
  } catch { return false; }
}
export function phpIncidentKey(entry: LogEntry) {
  if (!(isPhpError(entry.level) || entry.level === 'Warning' || entry.level === 'Deprecated') || entry.message.length > 1024) return null;
  const key = JSON.stringify([entry.level,entry.message]);
  return key.length <= 4096 ? key : null;
}
export function acceptsPhpIncident(value: string) {
  if (value.length > 4096) return false;
  try {
    const parts: unknown = JSON.parse(value);
    return Array.isArray(parts) && parts.length === 2 && typeof parts[0] === 'string' &&
      (PHP_ERROR_LEVELS as readonly string[]).includes(parts[0]) &&
      (isPhpError(parts[0]) || parts[0] === 'Warning' || parts[0] === 'Deprecated') &&
      typeof parts[1] === 'string' && parts[1].length <= 1024 && JSON.stringify(parts) === value;
  } catch { return false; }
}

class Ranked<T extends Group> {
  private readonly rows = new Map<string,T>();
  private omitted = 0;
  add(key: string | null, entry: LogEntry, create: (key:string)=>T) {
    if (key === null) { this.omitted++; return; }
    let row = this.rows.get(key);
    if (!row) {
      if (this.rows.size >= MAX_GROUPS) { this.omitted++; return; }
      row=create(key);this.rows.set(key,row);
    }
    row.count++;
    if (isPhpError(entry.level)) row.errors++;
    if (entry.level === 'Warning') row.warnings++;
  }
  result() {
    const rows=[...this.rows.values()].sort((a,b)=>b.errors-a.errors||b.warnings-a.warnings||b.count-a.count||a.firstLine-b.firstLine);
    return { rows:rows.slice(0,MAX_VISIBLE), omitted:this.omitted+rows.slice(MAX_VISIBLE).reduce((sum,row)=>sum+row.count,0) };
  }
}
function initial(key:string, entry:LogEntry):Group { return {key,count:0,errors:0,warnings:0,firstLine:entry.lineNumber}; }

export class PhpErrorDiagnostics {
  private readonly locations = new Ranked<Location>();
  private readonly incidents = new Ranked<Incident>();
  private missingLocation = 0;
  add(entry:LogEntry) {
    const { sourceFile,sourceLine }=entry.metadata;
    if (typeof sourceFile==='string' && validSourceLine(sourceLine)) {
      this.locations.add(phpLocationKey(entry),entry,key=>({...initial(key,entry),file:sourceFile,sourceLine}));
    } else this.missingLocation++;
    if (isPhpError(entry.level)||entry.level==='Warning'||entry.level==='Deprecated')
      this.incidents.add(phpIncidentKey(entry),entry,key=>({...initial(key,entry),level:entry.level,message:entry.message}));
  }
  result() { return { locations:this.locations.result(), incidents:this.incidents.result(), missingLocation:this.missingLocation }; }
}
export type PhpErrorDiagnosticsSummary=ReturnType<PhpErrorDiagnostics['result']>;
