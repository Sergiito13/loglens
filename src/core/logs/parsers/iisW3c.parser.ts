import { IIS_W3C_FORMAT, readIisFields, readIisRecord } from './iisW3cSyntax';
import type { LogEntry, LogParseIssue, LogParser } from './types';

export type IisLineResult = { kind: 'ignored' } | { kind: 'entry'; entry: LogEntry } | { kind: 'issue'; issue: LogParseIssue };
const ignored = { kind: 'ignored' } as const;

function unsigned(value: string | null, max = Number.MAX_SAFE_INTEGER): number | undefined {
  if (value === null || !/^\d{1,16}$/u.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= max ? number : undefined;
}

export function parseIisW3cRow(raw: string, lineNumber: number, fields: ReadonlyMap<string, number>): LogEntry | null {
  const record = readIisRecord(raw, fields);
  if (!record) return null;
  const { get, status, timestamp, method, path } = record;
  const safePath = path?.split(/[?#]/u, 1)[0].slice(0, 2048) || null;
  const durationMs = unsigned(get('time-taken'));
  const substatus = unsigned(get('sc-substatus'), 999);
  const win32Status = unsigned(get('sc-win32-status'), 0xffffffff);
  const bytesSent = unsigned(get('sc-bytes'));
  return {
    format: IIS_W3C_FORMAT, lineNumber, timestamp, level: 'access',
    message: [method, safePath].filter(Boolean).join(' '), raw,
    metadata: {
      method, path: safePath, status,
      ...(durationMs === undefined ? {} : { durationMs }),
      ...(substatus === undefined ? {} : { substatus }),
      ...(win32Status === undefined ? {} : { win32Status }),
      ...(bytesSent === undefined ? {} : { bytesSent }),
    },
  };
}

/** A file-scoped reader. Never reuse one instance across files or worker queries. */
export function createIisW3cLineReader() {
  let fields: ReadonlyMap<string, number> | null = null;
  let foreign = false;
  return (raw: string, lineNumber: number): IisLineResult => {
    const line = raw.replace(/^\uFEFF/u, '').trim();
    if (!line) return ignored;
    const issue = (reason: string): IisLineResult => ({ kind: 'issue', issue: { raw, lineNumber, reason } });
    if (/^#Software:/iu.test(line)) {
      foreign = !/^#Software:\s*(?:Microsoft\s+)?(?:Internet Information Services|IIS)(?:[\s\d./-]|$)/iu.test(line);
      fields = null;
      return ignored;
    }
    if (/^#Fields:/iu.test(line)) {
      fields = readIisFields(line);
      return fields ? ignored : issue('Declaración #Fields de IIS no válida.');
    }
    if (line.startsWith('#')) return ignored;
    if (!fields || foreign) return issue('El registro no tiene una declaración #Fields de IIS válida.');
    const entry = parseIisW3cRow(raw, lineNumber, fields);
    return entry ? { kind: 'entry', entry } : issue('Registro IIS incompatible con su declaración #Fields.');
  };
}

export const iisW3cParser: LogParser = {
  format: IIS_W3C_FORMAT,
  parseLine: () => null, // A bare row cannot be interpreted safely without #Fields.
  parseText(content) {
    const read = createIisW3cLineReader();
    const entries: LogEntry[] = [];
    const issues: LogParseIssue[] = [];
    let lineNumber = 0;
    for (const raw of content.split(/\r\n|\n|\r/u)) {
      const result = read(raw, ++lineNumber);
      if (result.kind === 'entry') entries.push(result.entry);
      if (result.kind === 'issue') issues.push(result.issue);
    }
    return { format: IIS_W3C_FORMAT, entries, issues, totalNonEmptyLines: entries.length + issues.length };
  },
};
