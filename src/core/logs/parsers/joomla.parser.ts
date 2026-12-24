import { createJoomlaFieldsState, JOOMLA_FORMAT, readJoomlaRow } from './joomlaSyntax';
import type { LogEntry, LogParseIssue, LogParser } from './types';

export function parseJoomlaRow(raw: string, lineNumber: number, fields: ReadonlyMap<string, number>): LogEntry | null {
  const row = readJoomlaRow(raw, fields);
  return row ? {
    format: JOOMLA_FORMAT, lineNumber, timestamp: row.timestamp, level: row.priority, message: row.message, raw,
    metadata: { category: row.category, clientIP: row.clientIP },
  } : null;
}

type JoomlaLineResult = { kind: 'ignored' } | { kind: 'entry'; entry: LogEntry } | { kind: 'issue'; issue: LogParseIssue };

export function createJoomlaLineReader() {
  const update = createJoomlaFieldsState();
  return (raw: string, lineNumber: number): JoomlaLineResult => {
    const { kind, fields } = update(raw);
    const issue = (reason: string): JoomlaLineResult => ({ kind: 'issue', issue: { raw, lineNumber, reason } });
    if (kind === 'fields' && !fields) return issue('Cabecera Joomla no compatible.');
    if (kind !== 'record') return { kind: 'ignored' };
    if (!fields) return issue('Registro sin cabecera Joomla válida.');
    const entry = parseJoomlaRow(raw, lineNumber, fields);
    return entry ? { kind: 'entry', entry } : issue('Registro Joomla incompatible con su cabecera.');
  };
}

export const joomlaParser: LogParser = {
  format: JOOMLA_FORMAT,
  parseLine: () => null,
  parseText(content) {
    const read = createJoomlaLineReader();
    const entries: LogEntry[] = [];
    const issues: LogParseIssue[] = [];
    let lineNumber = 0;
    for (const raw of content.split(/\r\n|\n|\r/u)) {
      const result = read(raw, ++lineNumber);
      if (result.kind === 'entry') entries.push(result.entry);
      if (result.kind === 'issue') issues.push(result.issue);
    }
    return { format: JOOMLA_FORMAT, entries, issues, totalNonEmptyLines: entries.length + issues.length };
  },
};
