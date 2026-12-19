import { isEventListKind, isKubernetesEvent, jsonRecord, KUBERNETES_EVENTS_FORMAT, scanEventList } from './kubernetesEventsSyntax';
import type { LogEntry, LogParseIssue, LogParser } from './types';

export const MAX_KUBERNETES_EVENT_BYTES = 16 * 1024 * 1024;
const MAX_PREVIEW = 4096;

const stringValue = (value: unknown) => typeof value === 'string' ? value : undefined;
const countValue = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;

function firstExplicitDate(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) continue;
    if (value.startsWith('0001-01-01T')) continue; // Kubernetes zero timestamp
    const time = Date.parse(value);
    if (Number.isFinite(time)) return new Date(time).toISOString();
  }
  return null;
}

function readEntry(value: unknown, raw: string, lineNumber: number, endLineNumber: number): LogEntry | null {
  if (!isKubernetesEvent(value)) return null;
  const event = jsonRecord(value)!;
  const resource = jsonRecord(event.regarding) ?? jsonRecord(event.involvedObject)!;
  const metadata = jsonRecord(event.metadata);
  const series = jsonRecord(event.series);
  const message = stringValue(event.note) ?? stringValue(event.message) ?? '';
  const count = countValue(series?.count) ?? countValue(event.count) ?? countValue(event.deprecatedCount) ?? 1;
  return {
    format: KUBERNETES_EVENTS_FORMAT,
    lineNumber, level: String(event.type).slice(0, 128),
    timestamp: firstExplicitDate(series?.lastObservedTime, event.lastTimestamp, event.deprecatedLastTimestamp,
      event.eventTime, event.firstTimestamp, event.deprecatedFirstTimestamp, metadata?.creationTimestamp),
    message: message.slice(0, MAX_PREVIEW),
    raw: raw.slice(0, MAX_PREVIEW),
    metadata: {
      reason: String(event.reason).slice(0, 128),
      namespace: (stringValue(resource.namespace) ?? stringValue(metadata?.namespace) ?? '').slice(0, 253),
      resourceKind: String(resource.kind).slice(0, 128),
      resourceName: String(resource.name).slice(0, 253),
      controller: (stringValue(event.reportingController) ?? stringValue(event.reportingComponent)
        ?? stringValue(jsonRecord(event.source)?.component) ?? '').slice(0, 256),
      occurrences: count,
      endLineNumber,
      previewTruncated: raw.length > MAX_PREVIEW || message.length > MAX_PREVIEW,
    },
  };
}

export function readKubernetesEventList(
  text: string,
  onEntry: (entry: LogEntry) => void,
  onIssue: (issue: LogParseIssue) => void,
): { nonEmptyLines: number } {
  const input = text.replace(/^\uFEFF/, '');
  let root: Record<string, unknown> | undefined;
  try { root = jsonRecord(JSON.parse(input)); }
  catch { throw new Error('El archivo de Kubernetes Events no es un documento JSON completo.'); }
  if (!root || !isEventListKind(root.kind, root.apiVersion) || !Array.isArray(root.items)
      || (root.kind === 'List' && !root.items.some(isKubernetesEvent))) {
    throw new Error('Se esperaba una lista JSON de eventos de Kubernetes.');
  }

  // Verify spans before emitting entries. This also rejects duplicate root-level items arrays.
  const spans: Array<[number, number]> = [];
  scanEventList(input, (start, end) => spans.push([start, end]));
  if (spans.length !== root.items.length) throw new Error('No se pudo identificar la lista de eventos en el JSON.');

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
      } else if (char !== '\n' && char !== ' ' && char !== '\t') {
        lineHasText = true;
      }
    }
  }

  for (const [index, [start, end]] of spans.entries()) {
    advance(start);
    const startLine = line;
    advance(end);
    const entry = readEntry(root.items[index], input.slice(start, end), startLine, line);
    if (entry) onEntry(entry);
    else {
      onIssue({ lineNumber: startLine, raw: input.slice(start, Math.min(end, start + MAX_PREVIEW)), reason: 'Elemento sin estructura de evento Kubernetes' });
    }
  }
  advance(input.length);
  return { nonEmptyLines: nonEmptyLines + Number(lineHasText) };
}

export const kubernetesEventsParser: LogParser = {
  format: KUBERNETES_EVENTS_FORMAT,
  parseLine(line, number) {
    try { return readEntry(JSON.parse(line), line, number, number); }
    catch { return null; }
  },
  parseText(content) {
    const entries: LogEntry[] = [];
    const issues: LogParseIssue[] = [];
    const { nonEmptyLines } = readKubernetesEventList(content, (entry) => entries.push(entry), (issue) => issues.push(issue));
    return { format: KUBERNETES_EVENTS_FORMAT, entries, issues, totalNonEmptyLines: nonEmptyLines };
  },
};
