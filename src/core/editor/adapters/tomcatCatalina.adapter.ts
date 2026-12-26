import { tomcatCatalinaParser, TOMCAT_LEVELS } from '../../logs/parsers/tomcatCatalina.parser';
import type { EditorAdapter } from './types';

const levelKind = (level: string) => level === 'SEVERE' ? 'level-error' : level === 'WARNING' ? 'level-warn'
  : level === 'INFO' ? 'level-info' : 'level-debug';
const validName = (value: string) => value.length <= 256 && /^[\w.$]+$/u.test(value);

export const tomcatCatalinaEditorAdapter: EditorAdapter = {
  format: tomcatCatalinaParser.format,
  parser: tomcatCatalinaParser,
  problems: [],
  filters: [
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: TOMCAT_LEVELS.map((value) => ({ value, label: value })),
      matches: (entry, value) => entry.level === value,
    },
    {
      id: 'logger', label: 'Clase de origen', allLabel: 'Todas las clases', options: [],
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
    { pattern: /^\d{2}-[A-Za-z]{3}-\d{4} \d{2}:\d{2}:\d{2}\.\d{3}/g, kind: 'date' },
    { pattern: /(?<=\s)(?:SEVERE|WARNING|INFO|CONFIG|FINEST|FINER|FINE)(?=\s+\[)/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (hora del registro, sin zona)', value: entry.timestamp?.replace('T', ' ') },
        { id: 'thread', label: 'Hilo', value: entry.metadata.thread },
        { id: 'logger', label: 'Clase de origen', value: entry.metadata.logger },
        { id: 'method', label: 'Método', value: entry.metadata.method },
      ],
      actions: [],
    };
  },
};
