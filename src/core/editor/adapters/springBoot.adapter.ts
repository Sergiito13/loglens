import { springBootParser } from '../../logs/parsers/springBoot.parser';
import type { EditorAdapter } from './types';
import { acceptsSpringWindow, matchesSpringWindow, springIncident } from '../../logs/analysis/springBootDiagnostics';

const levels = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR'];
const levelKind = (level: string) => 'level-' + level.toLowerCase();
const validName = (value: string) => value.length <= 256 && /^[\w.$/-]+$/u.test(value);

export const springBootEditorAdapter: EditorAdapter = {
  format: springBootParser.format,
  parser: springBootParser,
  problems: [],
  filters: [
    { id: 'springRecord', label: 'Evento', allLabel: 'Todos los eventos', options: [
      { value: 'valid', label: 'Eventos válidos' }, { value: 'trace', label: 'Con traza' }, { value: 'incident', label: 'ERROR o WARN' }],
      matches: (entry, value) => value === 'valid' || (value === 'trace' ? Number(entry.metadata.endLineNumber) > entry.lineNumber : value === 'incident' && springIncident(entry)) },
    { id: 'springThread', label: 'Hilo', allLabel: 'Todos los hilos', options: [],
      acceptsOption: value => value.length > 0 && value.length <= 256,
      matches: (entry, value) => entry.metadata.thread === value },
    { id: 'springWindow', label: 'Intervalo', allLabel: 'Todo el intervalo', options: [],
      acceptsOption: acceptsSpringWindow, matches: matchesSpringWindow },
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: levels.map((value) => ({ value, label: value })),
      matches: (entry, value) => entry.level === value,
    },
    {
      id: 'logger', label: 'Logger', allLabel: 'Todos los loggers', options: [],
      acceptsText: validName,
      matches: (entry, value) => entry.metadata.logger === value,
    },
    {
      id: 'exceptionClass', label: 'Clase de excepción', allLabel: 'Todas las excepciones', options: [],
      acceptsText: validName,
      matches: (entry, value) => entry.metadata.exceptionClass === value,
    },
  ],
  syntax: [
    { pattern: /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}[.,]\d{3}(?:Z|[+-]\d{2}:?\d{2})?/g, kind: 'date' },
    { pattern: /(?<=\s)(?:TRACE|DEBUG|INFO|WARN|ERROR)(?=\s+(?:\d+\s+)?---)/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha', value: entry.timestamp?.replace('T', ' ') },
        { id: 'thread', label: 'Hilo', value: entry.metadata.thread },
        { id: 'logger', label: 'Logger', value: entry.metadata.logger },
        { id: 'application', label: 'Aplicación o grupo', value: entry.metadata.application ?? entry.metadata.applicationContext },
        { id: 'applicationGroup', label: 'Grupo', value: entry.metadata.applicationGroup },
      ],
      actions: [],
    };
  },
};
