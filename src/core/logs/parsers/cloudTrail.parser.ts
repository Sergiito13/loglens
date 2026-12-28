import { identityEvidence } from '../analysis/cloudTrailDiagnostics';
import { CLOUDTRAIL_FORMAT, cloudTrailTime, isCloudTrailRecord, objectValue, scanCloudTrail } from './cloudTrailSyntax';
import type { LogEntry, LogParseIssue, LogParser } from './types';

export const MAX_CLOUDTRAIL_BYTES = 16 * 1024 * 1024;
const MAX_RECORDS = 100_000;
const MAX_PREVIEW = 4096;
const field = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 256) : '';

function readEntry(value: unknown, raw: string, lineNumber: number, endLineNumber: number, recordNumber: number): LogEntry | null {
  if (!isCloudTrailRecord(value)) return null;
  const event = objectValue(value)!;
  // Only an explicit nonempty error code is evidence; errorMessage, missing response or write/read are not.
  const errorCode = field(event.errorCode);
  const eventSource = field(event.eventSource);
  const action = field(event.eventName);
  return {
    format: CLOUDTRAIL_FORMAT, lineNumber, timestamp: cloudTrailTime(event.eventTime),
    level: errorCode ? 'ERROR' : 'AUDIT',
    message: [eventSource, action, errorCode].filter(Boolean).join(' · '),
    raw: raw.slice(0, MAX_PREVIEW),
    metadata: {
      eventSource, action, errorCode, identityType: field(objectValue(event.userIdentity)?.type),
      region: field(event.awsRegion), recordNumber, endLineNumber,
      eventID: String(event.eventID), eventType: field(event.eventType), eventCategory: field(event.eventCategory),
      identityEvidence: identityEvidence(objectValue(event.userIdentity)),
      readOnly: typeof event.readOnly === 'boolean' ? event.readOnly : null,
      managementEvent: typeof event.managementEvent === 'boolean' ? event.managementEvent : null,
      previewTruncated: raw.length > MAX_PREVIEW,
    },
  };
}

export function readCloudTrail(
  text: string, onEntry: (entry: LogEntry) => void, onIssue: (issue: LogParseIssue) => void,
): { nonEmptyLines: number } {
  const input = text.replace(/^\uFEFF/, '');
  // Byte guard at import, character guard for direct parsing.
  if (input.length > MAX_CLOUDTRAIL_BYTES) throw new Error('El documento CloudTrail supera 16 MiB.');
  let root: Record<string, unknown> | undefined;
  try { root = objectValue(JSON.parse(input)); }
  catch { throw new Error('CloudTrail necesita un documento JSON completo.'); }
  if (!Array.isArray(root?.Records) || !root.Records.some(isCloudTrailRecord)) {
    throw new Error('Se esperaba un documento CloudTrail con Records y eventos reconocibles.');
  }
  if (root.Records.length > MAX_RECORDS) throw new Error('CloudTrail admite hasta 100.000 elementos por documento.');
  const spans: Array<[number, number]> = [];
  const scan = scanCloudTrail(input, (start, end) => spans.push([start, end]));
  if (scan.recordsKeys !== 1 || spans.length !== root.Records.length) throw new Error('No se pudo identificar una única lista Records.');
  let line = 1;
  let nonEmptyLines = 0;
  let cursor = 0;
  let lineHasText = false;
  function advance(end: number) {
    for (; cursor < end; cursor++) {
      const char = input[cursor];
      if (char === '\r' || char === '\n' && input[cursor - 1] !== '\r') {
        line++;
        if (lineHasText) nonEmptyLines++;
        lineHasText = false;
      } else if (char !== '\n' && char !== ' ' && char !== '\t') lineHasText = true;
    }
  }
  for (const [index, [start, end]] of spans.entries()) {
    advance(start);
    const startLine = line;
    advance(end);
    const entry = readEntry(root.Records[index], input.slice(start, end), startLine, line, index + 1);
    if (entry) onEntry(entry);
    else onIssue({ lineNumber: startLine, raw: input.slice(start, Math.min(end, start + MAX_PREVIEW)), reason: 'Elemento sin estructura CloudTrail reconocible' });
  }
  advance(input.length);
  return { nonEmptyLines: nonEmptyLines + Number(lineHasText) };
}

export const cloudTrailParser: LogParser = {
  format: CLOUDTRAIL_FORMAT,
  // The format is a document: never reinterpret records or arbitrary JSON lines as standalone events.
  parseLine: () => null,
  parseText(content) {
    const entries: LogEntry[] = [];
    const issues: LogParseIssue[] = [];
    const { nonEmptyLines } = readCloudTrail(content, entry => entries.push(entry), issue => issues.push(issue));
    return { format: CLOUDTRAIL_FORMAT, entries, issues, totalNonEmptyLines: nonEmptyLines };
  },
};

