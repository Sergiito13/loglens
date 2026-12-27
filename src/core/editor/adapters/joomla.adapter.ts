import { joomlaParser } from '../../logs/parsers/joomla.parser';
import { isJoomlaError, JOOMLA_LEVELS } from '../../logs/parsers/joomlaSyntax';
import { acceptsJoomlaIncidentKey, acceptsJoomlaWindow, isJoomlaIncident, joomlaCategoryAllowed, joomlaIncidentKey } from '../../logs/analysis/joomlaDiagnostics';
import type { EditorAdapter, EditorInspectorAction } from './types';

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
    { id: 'joomlaRecord', label: 'Registro Joomla', allLabel: 'Todos los registros',
      options: [{ value: 'valid', label: 'Eventos válidos' }, { value: 'incident', label: 'Errores y avisos' },
        { value: 'other', label: 'NOTICE, INFO y DEBUG' }, { value: 'missing-category', label: 'Sin categoría' }],
      matches: (entry, value) => value === 'valid' || (value === 'incident' ? isJoomlaIncident(entry.level)
        : value === 'other' ? !isJoomlaIncident(entry.level) : value === 'missing-category' && entry.metadata.category === null) },
    { id: 'level', label: 'Prioridad', allLabel: 'Todas las prioridades',
      options: [{ value: '@joomla-errors', label: 'Errores y críticos' }, ...JOOMLA_LEVELS.map(value => ({ value, label: value }))],
      matches: (entry, value) => value === '@joomla-errors' ? isJoomlaError(entry.level) : entry.level === value },
    { id: 'category', label: 'Categoría', allLabel: 'Todas las categorías', options: [],
      acceptsText: joomlaCategoryAllowed, acceptsOption: joomlaCategoryAllowed, matches: (entry, value) => entry.metadata.category === value },
    { id: 'joomlaIncident', label: 'Incidencia exacta', allLabel: 'Todas las incidencias', options: [],
      acceptsOption: acceptsJoomlaIncidentKey, matches: (entry, value) => joomlaIncidentKey(entry) === value },
    { id: 'joomlaWindow', label: 'Intervalo UTC', allLabel: 'Todo el intervalo', options: [], acceptsOption: acceptsJoomlaWindow,
      matches: (entry, value) => { const [start, end] = value.split(':').map(Number); const time = Date.parse(entry.timestamp ?? ''); return time >= start && time < end; } },
  ],
  searchValues: entry => [entry.message, entry.level, entry.timestamp, entry.metadata.category, entry.metadata.clientIP],
  inspect(entry) {
    const { category, clientIP } = entry.metadata;
    const actions: EditorInspectorAction[] = [];
    if (typeof category === 'string' && joomlaCategoryAllowed(category)) actions.push({ id: 'joomla-category', label: 'Ver esta categoría', filters: { category } });
    return {
      badge: { label: entry.level, kind: isJoomlaError(entry.level) ? 'level-error' : entry.level === 'WARNING' ? 'level-warn' : 'level-info' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'priority', label: 'Prioridad', value: entry.level },
        { id: 'category', label: 'Categoría', value: category },
        { id: 'clientIP', label: 'IP del cliente (original)', value: clientIP },
      ],
      actions,
    };
  },
};
