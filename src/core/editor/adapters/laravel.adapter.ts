import { laravelParser } from '../../logs/parsers/laravel.parser';
import { LARAVEL_LEVELS, normalizeExceptionClass } from '../../logs/parsers/laravelException';
import type { EditorAdapter } from './types';

const levelKind = (level: string) => ['CRITICAL', 'ALERT', 'EMERGENCY'].includes(level)
  ? 'level-crit' : level === 'WARNING' ? 'level-warn' : 'level-' + level.toLowerCase();
const isExceptionClass = (value: string) => /^[A-Za-z_]\w*(?:\\[A-Za-z_]\w*)*$/u.test(value);

export const laravelEditorAdapter: EditorAdapter = {
  format: laravelParser.format,
  parser: laravelParser,
  problems: [],
  searchParsedMessage: true,
  filters: [
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: LARAVEL_LEVELS.map((value) => ({ value, label: value })),
      matches: (entry, value) => entry.level === value,
    },
    {
      id: 'exceptionClass', label: 'Clase de excepción', allLabel: 'Todas las excepciones', options: [],
      acceptsText: (value) => isExceptionClass(normalizeExceptionClass(value)),
      matches: (entry, value) => entry.metadata.exceptionClass === normalizeExceptionClass(value),
    },
  ],
  syntax: [
    { pattern: /^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\]/g, kind: 'date' },
    { pattern: /(?<=\.)(?:DEBUG|INFO|NOTICE|WARNING|ERROR|CRITICAL|ALERT|EMERGENCY)(?=:)/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (hora del registro)', value: entry.timestamp?.replace('T', ' ') },
        { id: 'channel', label: 'Canal', value: entry.metadata.channel },
        { id: 'exceptionClass', label: 'Excepción', value: entry.metadata.exceptionClass },
      ],
      actions: [],
    };
  },
};
