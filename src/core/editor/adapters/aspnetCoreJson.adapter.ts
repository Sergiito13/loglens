import { aspnetCoreJsonParser } from '../../logs/parsers/aspnetCoreJson.parser';
import type { LogEntry } from '../../logs/parsers/types';
import type { EditorAdapter } from './types';
import { acceptsAspnetWindow, matchesAspnetWindow } from '../../logs/analysis/aspnetCoreDiagnostics';

export const ASPNET_CORE_ERROR_FILTER = '@aspnet-core-errors';
const levels = ['Trace', 'Debug', 'Information', 'Warning', 'Error', 'Critical'];
const levelKind = (level: string) => {
  if (level === 'Critical') return 'level-crit';
  if (level === 'Error') return 'level-error';
  return level === 'Warning' ? 'level-warn' : 'level-info';
};
const hasException = (entry: LogEntry) =>
  typeof entry.metadata.exception === 'string' && entry.metadata.exception.length > 0;
const validEventId = (value: string) =>
  /^-?(?:0|[1-9]\d{0,9})$/u.test(value) && Number(value) >= -2147483648 && Number(value) <= 2147483647;
const validCategory = (value: string) =>
  value.trim().length > 0 && value.length <= 256 && !/[\r\n]/u.test(value);

export const aspnetCoreJsonEditorAdapter: EditorAdapter = {
  format: aspnetCoreJsonParser.format,
  parser: aspnetCoreJsonParser,
  problems: [],
  filters: [
    { id: 'aspnetRecord', label: 'Registro ASP.NET', allLabel: 'Todos los registros',
      options: [{ value: 'valid', label: 'Eventos válidos' }, { value: 'incident', label: 'Error, Critical o Warning' },
        { value: 'untyped', label: 'Excepción sin tipo reconocido' }, { value: 'no-request', label: 'Sin RequestId inequívoco' }],
      matches: (entry,value) => value === 'valid' ||
        (value === 'incident' && ['Error','Critical','Warning'].includes(entry.level)) ||
        (value === 'untyped' && hasException(entry) && !entry.metadata.exceptionType) ||
        (value === 'no-request' && !entry.metadata.requestId) },
    { id: 'aspnetWindow', label: 'Intervalo UTC', allLabel: 'Todo el intervalo', options: [],
      acceptsOption: acceptsAspnetWindow, matches: matchesAspnetWindow },
    { id: 'exceptionType', label: 'Tipo de excepción', allLabel: 'Todos los tipos', options: [],
      acceptsText: value => value.length <= 256 && /^(?:[\w+]+.)+[\w+]*Exception$/u.test(value),
      matches: (entry,value) => entry.metadata.exceptionType === value },
    { id: 'requestId', label: 'RequestId', allLabel: 'Todas las peticiones', options: [],
      acceptsText: value => value.length <= 256 && /^[A-Za-z0-9._:-]+$/u.test(value),
      matches: (entry,value) => entry.metadata.requestId === value },
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: [{ value: ASPNET_CORE_ERROR_FILTER, label: 'Errores (Error y Critical)' },
        ...levels.map((value) => ({ value, label: value }))],
      matches: (entry, value) => value === ASPNET_CORE_ERROR_FILTER
        ? entry.level === 'Error' || entry.level === 'Critical' : entry.level === value,
    },
    {
      id: 'category', label: 'Categoría', allLabel: 'Todas las categorías', options: [],
      acceptsText: validCategory,
      matches: (entry, value) => entry.metadata.category === value,
    },
    {
      id: 'eventId', label: 'EventId', allLabel: 'Todos los EventId', options: [],
      acceptsText: validEventId,
      matches: (entry, value) => entry.metadata.eventId === Number(value),
    },
    {
      id: 'exception', label: 'Excepción', allLabel: 'Excepciones: todas',
      options: [{ value: 'with', label: 'Con excepción' }, { value: 'without', label: 'Sin excepción' }],
      matches: (entry, value) => hasException(entry) === (value === 'with'),
    },
  ],
  syntax: [
    { pattern: /(?<="Timestamp":\s*")[^"\\]+(?=")/g, kind: 'date' },
    { pattern: /(?<="LogLevel":\s*")(?:Trace|Debug|Information|Warning|Error|Critical)(?=")/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  searchValues(entry) {
    const { category, eventId, exception, sourceTimestamp, originalFormat, requestId, exceptionType } = entry.metadata;
    return [entry.message, entry.level, category, eventId, exception, sourceTimestamp, originalFormat, requestId, exceptionType];
  },
  inspect(entry) {
    const { category, eventId, exception, sourceTimestamp, originalFormat, scopeCount, requestId, exceptionType } = entry.metadata;
    const sections = [
      { id: 'exception', label: 'Excepción', text: exception },
      { id: 'template', label: 'Plantilla del mensaje', text: originalFormat },
    ].flatMap(({ id, label, text }) => typeof text === 'string' && text ? [{ id, label, text }] : []);
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha original', value: sourceTimestamp },
        { id: 'category', label: 'Categoría', value: category },
        { id: 'eventId', label: 'EventId', value: eventId },
        { id: 'requestId', label: 'RequestId', value: requestId },
        { id: 'exceptionType', label: 'Tipo de excepción', value: exceptionType },
        { id: 'scopeCount', label: 'Scopes', value: scopeCount },
      ],
      sections,
      actions: typeof requestId === 'string' ? [{ id: 'aspnet-request', label: 'Ver esta petición', filters: { requestId } }] : [],
    };
  },
};
