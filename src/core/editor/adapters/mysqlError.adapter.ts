import { mysqlErrorParser } from '../../logs/parsers/mysqlError.parser';
import type { EditorAdapter } from './types';

const levels = ['System', 'Error', 'Warning', 'Note'];
const codePattern = /^MY-\d{6}$/u;
const subsystemPattern = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;
const levelKind = (level: string) => level === 'Error' ? 'level-error' : level === 'Warning' ? 'level-warn' : 'level-info';

export const mysqlErrorEditorAdapter: EditorAdapter = {
  format: mysqlErrorParser.format,
  parser: mysqlErrorParser,
  problems: [],
  filters: [
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: levels.map((value) => ({ value, label: value })),
      matches: (entry, value) => entry.level === value,
    },
    {
      id: 'errorCode', label: 'Código MySQL', allLabel: 'Todos los códigos', options: [],
      acceptsText: (value) => codePattern.test(value),
      matches: (entry, value) => entry.metadata.errorCode === value,
    },
    {
      id: 'subsystem', label: 'Subsistema', allLabel: 'Todos los subsistemas', options: [],
      acceptsText: (value) => subsystemPattern.test(value),
      matches: (entry, value) => String(entry.metadata.subsystem).toLowerCase() === value.toLowerCase(),
    },
  ],
  syntax: [
    { pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}(?:Z|[+-]\d{2}:\d{2})/g, kind: 'date' },
    { pattern: /(?<=^\S+[ \t]+\d+[ \t]+\[)(?:System|Error|Warning|Note)(?=\][ \t]+\[MY-\d{6}\])/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  searchValues(entry) {
    const { errorCode, subsystem, threadId, sourceTimestamp } = entry.metadata;
    return [entry.message, entry.level, errorCode, subsystem, threadId, sourceTimestamp];
  },
  inspect(entry) {
    const { sourceTimestamp, errorCode, subsystem, threadId } = entry.metadata;
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha original', value: sourceTimestamp },
        { id: 'errorCode', label: 'Código MySQL', value: errorCode },
        { id: 'subsystem', label: 'Subsistema', value: subsystem },
        { id: 'threadId', label: 'Hilo', value: threadId },
      ],
      actions: [],
    };
  },
};
