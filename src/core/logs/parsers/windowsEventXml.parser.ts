import { SaxesParser, type SaxesTagNS } from 'saxes';
import { MAX_WINDOWS_XML_BYTES, WINDOWS_EVENT_NAMESPACE, WINDOWS_EVENT_XML_FORMAT } from './windowsEventXmlSyntax';
import type { LogEntry, LogParseIssue, LogParser } from './types';

export const WINDOWS_LEVELS = ['LOG_ALWAYS', 'CRITICAL', 'ERROR', 'WARNING', 'INFORMATION', 'VERBOSE', 'CUSTOM', 'UNKNOWN'] as const;
const PREVIEW = 4096;
const MAX_DEPTH = 64;
const systemFields = new Set(['EventID', 'Level', 'Computer', 'Channel', 'EventRecordID']);
const attribute = (tag: SaxesTagNS, name: string) => Object.values(tag.attributes).find(a => a.local === name && !a.uri)?.value;

function date(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return null;
  const wall = Date.parse(match[1] + 'Z');
  const actual = Date.parse(value);
  return Number.isFinite(wall) && Number.isFinite(actual) &&
    new Date(wall).toISOString().slice(0, 19) === match[1] ? new Date(actual).toISOString() : null;
}

function numeric(value: string | undefined, max: number): number | null {
  return value !== undefined && /^\d{1,10}$/.test(value) && Number(value) <= max ? Number(value) : null;
}

type Capture = { name: string; depth: number; text: string; truncated: boolean };
type EventState = {
  start: number; depth: number; system: number; fields: Map<string, string>; invalid: boolean; capture?: Capture;
};

function field(state: EventState, name: string, value: string | undefined, max = 256) {
  if (state.fields.has(name)) { state.invalid = true; return; }
  if (value !== undefined) state.fields.set(name, value.length <= max ? value : '');
}

function toEntry(state: EventState, raw: string, lineNumber: number, endLineNumber: number, ordinal: number): LogEntry | null {
  const values = state.fields;
  const eventId = numeric(values.get('EventID'), 65535);
  const provider = values.get('Provider');
  if (state.invalid || state.system !== 1 || eventId === null || !provider) return null;
  const levelNumber = numeric(values.get('Level'), 255);
  const level = levelNumber === null ? 'UNKNOWN' : levelNumber <= 5 ? (WINDOWS_LEVELS[levelNumber] ?? 'UNKNOWN') : 'CUSTOM';
  return { format: WINDOWS_EVENT_XML_FORMAT, lineNumber, level, timestamp: date(values.get('SystemTime')),
    message: values.get('Message') ?? '', raw,
    metadata: { provider, eventId, levelNumber, computer: values.get('Computer') || null,
      channel: values.get('Channel') || null, recordId: values.get('EventRecordID') || null,
      endLineNumber, ordinal } };
}

/** Parse complete well-formed XML, including consecutive Event fragments; never expand DTDs or fetch resources. */
export function readWindowsEventXml(source: string, onEntry: (entry: LogEntry) => void, onIssue: (issue: LogParseIssue) => void): { nonEmptyLines: number } {
  if (source.length > MAX_WINDOWS_XML_BYTES) throw new RangeError('El XML supera el límite de 32 MiB.');
  const rawSource = source.replace(/^\uFEFF/, '');
  const input = rawSource.replace(/^<\?xml\s[^?]{0,256}\?>/, value => value.replace(/[^\r\n]/g, ' '));
  const parser = new SaxesParser({ xmlns: true, fragment: true });
  const stack: SaxesTagNS[] = [];
  let active: EventState | undefined;
  let wrapper = false;
  let ordinal = 0;
  let cursor = 0, line = 1, nonEmptyLines = 0, nonEmpty = false;
  function advance(end: number) {
    for (; cursor < end; cursor++) {
      const char = rawSource[cursor];
      if (char === '\r' || char === '\n' && rawSource[cursor - 1] !== '\r') {
        line++;
        if (nonEmpty) nonEmptyLines++;
        nonEmpty = false;
      } else if (char !== '\n' && char !== ' ' && char !== '\t') nonEmpty = true;
    }
  }
  let tagStart = 0;
  parser.on('doctype', () => { throw new Error('No se permiten DTD ni entidades externas en XML de eventos.'); });
  parser.on('error', () => { throw new Error('El XML de eventos no está bien formado.'); });
  parser.on('opentagstart', () => { tagStart = input.lastIndexOf('<', Math.max(0, parser.position - 1)); });
  parser.on('opentag', tag => {
    stack.push(tag);
    const depth = stack.length;
    if (depth > MAX_DEPTH) throw new RangeError('El XML excede la profundidad permitida.');
    if (!active) {
      if (depth === 1 && tag.local === 'Events' && (!tag.uri || tag.uri === WINDOWS_EVENT_NAMESPACE) && !wrapper && ordinal === 0) {
        wrapper = true;
        return;
      }
      if ((depth === 1 && !wrapper || depth === 2 && wrapper) && tag.local === 'Event' && tag.uri === WINDOWS_EVENT_NAMESPACE) {
        active = { start: tagStart, depth, system: 0, fields: new Map(), invalid: false };
        return;
      }
      throw new Error('Se esperaba un Event o una colección Events de Windows.');
    }
    if (active.capture && active.capture.name !== 'Message' && depth > active.capture.depth) active.invalid = true;
    const parent = stack[depth - 2];
    if (depth === active.depth + 1 && tag.local === 'System' && tag.uri === WINDOWS_EVENT_NAMESPACE) active.system++;
    if (tag.uri !== WINDOWS_EVENT_NAMESPACE || parent?.uri !== WINDOWS_EVENT_NAMESPACE || depth !== active.depth + 2) return;
    if (parent.local === 'System') {
      if (tag.local === 'Provider') field(active, 'Provider', attribute(tag, 'Name') ?? attribute(tag, 'EventSourceName'));
      else if (tag.local === 'TimeCreated') field(active, 'SystemTime', attribute(tag, 'SystemTime'));
      else if (systemFields.has(tag.local)) active.capture = { name: tag.local, depth, text: '', truncated: false };
    } else if (parent.local === 'RenderingInfo' && tag.local === 'Message') {
      active.capture = { name: 'Message', depth, text: '', truncated: false };
    }
  });
  const captureText = (text: string) => {
    const capture = active?.capture;
    if (capture) {
      const remaining = PREVIEW - capture.text.length;
      capture.text += text.slice(0, remaining);
      capture.truncated ||= text.length > remaining;
    } else if (!active && text.trim()) throw new Error('Texto fuera de los eventos XML.');
  };
  parser.on('text', captureText);
  parser.on('cdata', captureText);
  parser.on('closetag', () => {
    const depth = stack.length;
    if (active?.capture?.depth === depth) {
      const capture = active.capture;
      field(active, capture.name, capture.truncated && capture.name !== 'Message' ? '' : capture.text.trim(), capture.name === 'Message' ? PREVIEW : 256);
      delete active.capture;
    }
    if (active?.depth === depth) {
      advance(active.start);
      const begin = line;
      const end = parser.position;
      advance(end);
      const raw = rawSource.slice(active.start, Math.min(end, active.start + PREVIEW));
      const entry = toEntry(active, raw, begin, line, ++ordinal);
      if (entry) onEntry(entry);
      else onIssue({ lineNumber: begin, raw, reason: 'Evento sin System, proveedor o EventID válido' });
      active = undefined;
    }
    stack.pop();
  });
  parser.write(input).close();
  if (!ordinal) throw new Error('El XML no contiene eventos de Windows.');
  advance(input.length);
  return { nonEmptyLines: nonEmptyLines + Number(nonEmpty) };
}

export const windowsEventXmlParser: LogParser = {
  format: WINDOWS_EVENT_XML_FORMAT,
  parseLine(line, number) {
    try {
      const result = windowsEventXmlParser.parseText!(line);
      if (result.entries.length !== 1 || result.issues.length) return null;
      const entry = result.entries[0];
      return { ...entry, lineNumber: number, metadata: { ...entry.metadata, endLineNumber: number } };
    } catch { return null; }
  },
  parseText(content) {
    const entries: LogEntry[] = [], issues: LogParseIssue[] = [];
    const { nonEmptyLines } = readWindowsEventXml(content, entry => entries.push(entry), issue => issues.push(issue));
    return { format: WINDOWS_EVENT_XML_FORMAT, entries, issues, totalNonEmptyLines: nonEmptyLines };
  },
};
