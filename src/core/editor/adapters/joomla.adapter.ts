import { joomlaParser } from '../../logs/parsers/joomla.parser';
import { isJoomlaError, JOOMLA_LEVELS } from '../../logs/parsers/joomlaSyntax';
import type { EditorAdapter } from './types';

const categoryAllowed = (value: string) => value.length > 0 && value.length <= 512 && !/[\r\n\t]/u.test(value);

export const joomlaEditorAdapter: EditorAdapter = {
  format: joomlaParser.format,
  parser: joomlaParser,
  problems: [],
  syntax: [
    { pattern: /^#[^\r\n]*/gu, kind: 'date' },
    { pattern: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})/gu, kind: 'date' },
  ],
  classifyProblem: () => null,
  filters: [
    { id: 'level', label: 'Prioridad', allLabel: 'Todas las prioridades',
      options: JOOMLA_LEVELS.map(value => ({ value, label: value })),
      matches: (entry, value) => entry.level === value },
    { id: 'category', label: 'Categoría', allLabel: 'Todas las categorías', options: [],
      acceptsText: categoryAllowed, acceptsOption: categoryAllowed, matches: (entry, value) => entry.metadata.category === value },
  ],
  searchValues: entry => [entry.message, entry.level, entry.timestamp, entry.metadata.category, entry.metadata.clientIP],
  inspect(entry) {
    const { category, clientIP } = entry.metadata;
    return {
      badge: { label: entry.level, kind: isJoomlaError(entry.level) ? 'level-error' : entry.level === 'WARNING' ? 'level-warn' : 'level-info' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'priority', label: 'Prioridad', value: entry.level },
        { id: 'category', label: 'Categoría', value: category },
        { id: 'clientIP', label: 'IP del cliente (original)', value: clientIP },
      ],
      actions: typeof category === 'string' && categoryAllowed(category) ? [{ id: 'joomla-category', label: 'Ver esta categoría', filters: { category } }] : [],
    };
  },
};
