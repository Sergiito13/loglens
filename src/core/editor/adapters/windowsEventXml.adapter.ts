import { windowsEventXmlParser } from '../../logs/parsers/windowsEventXml.parser';
import type { EditorAdapter } from './types';

/** Physical XML lines are the source of truth. Only complete single-line records can be inspected. */
export const windowsEventXmlEditorAdapter: EditorAdapter = {
  format: windowsEventXmlParser.format,
  parser: windowsEventXmlParser,
  problems: [],
  filters: [],
  syntax: [
    { pattern: /<\/?[\w:.-]+/g, kind: 'level-info' },
    { pattern: /\b[\w:.-]+(?=\s*=)/g, kind: 'level-warn' },
    { pattern: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, kind: 'date' },
    { pattern: /<Level>[12]<\/Level>/g, kind: 'level-error' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return { badge: { label: entry.level, kind: entry.level === 'CRITICAL' || entry.level === 'ERROR' ? 'level-error' : entry.level === 'WARNING' ? 'level-warn' : 'level-info' },
      message: entry.message, fields: [
        { id: 'provider', label: 'Proveedor', value: entry.metadata.provider },
        { id: 'eventId', label: 'Event ID', value: entry.metadata.eventId },
        { id: 'levelNumber', label: 'Nivel original', value: entry.metadata.levelNumber },
        { id: 'channel', label: 'Canal', value: entry.metadata.channel },
        { id: 'computer', label: 'Equipo', value: entry.metadata.computer },
        { id: 'recordId', label: 'Record ID', value: entry.metadata.recordId },
        { id: 'time', label: 'Fecha UTC', value: entry.timestamp },
      ], actions: [] };
  },
};
