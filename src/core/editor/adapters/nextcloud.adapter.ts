import { NEXTCLOUD_LEVELS, nextcloudParser } from '../../logs/parsers/nextcloud.parser';
import type { LogEntry } from '../../logs/parsers/types';
import type { EditorAdapter } from './types';

const exactText = (limit: number) => (value: string) =>
  value.length <= limit && value.trim().length > 0 && !/[\r\n]/u.test(value);

export function nextcloudGroupKey(app: string | null, exception: string): string {
  return JSON.stringify([app, exception]);
}

function validGroup(value: string): boolean {
  if (value.length > 2400) return false;
  try {
    const pair = JSON.parse(value) as unknown;
    return Array.isArray(pair) && pair.length === 2 &&
      (pair[0] === null || (typeof pair[0] === 'string' && exactText(128)(pair[0]))) &&
      typeof pair[1] === 'string' && exactText(256)(pair[1]) &&
      value === nextcloudGroupKey(pair[0] as string | null, pair[1]);
  } catch {
    return false;
  }
}

function severity(level: string): string {
  return level === 'FATAL' ? 'level-crit' : level === 'ERROR' ? 'level-error' : level === 'WARNING' ? 'level-warn' : 'level-info';
}

const isError = (entry: LogEntry) => entry.level === 'ERROR' || entry.level === 'FATAL';

export const nextcloudEditorAdapter: EditorAdapter = {
  format: nextcloudParser.format,
  parser: nextcloudParser,
  problems: [],
  filters: [
    { id: 'level', label: 'Nivel', allLabel: 'Todos los niveles',
      options: [{ value: '@nextcloud-errors', label: 'Error y fatal' }, ...NEXTCLOUD_LEVELS.map(value => ({ value, label: value }))],
      matches: (entry, value) => value === '@nextcloud-errors' ? isError(entry) : entry.level === value },
    { id: 'nextcloudRecord', label: 'Registro Nextcloud', allLabel: 'Todos los registros',
      options: [{ value: 'valid', label: 'Eventos válidos' }, { value: 'affected-app', label: 'Avisos o errores con app identificada' },
        { value: 'missing-app', label: 'Sin app' }, { value: 'missing-request', label: 'Sin petición' }],
      matches: (entry, value) => value === 'valid' ||
        (value === 'affected-app' && typeof entry.metadata.app === 'string' && (isError(entry) || entry.level === 'WARNING')) ||
        (value === 'missing-app' && entry.metadata.app === null) || (value === 'missing-request' && entry.metadata.reqId === null) },
    { id: 'app', label: 'Aplicación', allLabel: 'Todas las aplicaciones', options: [],
      acceptsText: exactText(128), matches: (entry, value) => entry.metadata.app === value },
    { id: 'reqId', label: 'ID de petición', allLabel: 'Todas las peticiones', options: [],
      acceptsText: exactText(256), matches: (entry, value) => entry.metadata.reqId === value },
    { id: 'incident', label: 'Excepción por app', allLabel: 'Todas las excepciones', options: [],
      acceptsOption: validGroup, matches: (entry, value) => {
        const { app, exceptionClass } = entry.metadata;
        return (isError(entry) || entry.level === 'WARNING') && typeof exceptionClass === 'string' &&
          nextcloudGroupKey(typeof app === 'string' ? app : null, exceptionClass) === value;
      } },
  ],
  syntax: [
    { pattern: /(?<="time":\s*")[^"\\]+(?=")/g, kind: 'date' },
    { pattern: /(?<="level":\s*)[0-4](?=\s*[,}])/g, kind: ([level]) => severity(NEXTCLOUD_LEVELS[Number(level)]) },
  ],
  classifyProblem: () => null,
  searchValues(entry) {
    const { app, reqId, method, path, exceptionClass, sourceTimestamp, trace } = entry.metadata;
    return [entry.message, entry.level, app, reqId, method, path, exceptionClass, sourceTimestamp, trace];
  },
  inspect(entry) {
    const { reqId, app, method, path, sourceTimestamp, exceptionClass, trace } = entry.metadata;
    return {
      badge: { label: entry.level, kind: severity(entry.level) },
      message: entry.message,
      fields: [
        { id: 'time', label: 'Fecha original', value: sourceTimestamp },
        { id: 'app', label: 'Aplicación', value: app },
        { id: 'reqId', label: 'ID de petición', value: reqId },
        { id: 'method', label: 'Método', value: method },
        { id: 'path', label: 'Ruta', value: path },
        { id: 'exception', label: 'Excepción', value: exceptionClass },
      ],
      sections: typeof trace === 'string' ? [{ id: 'nextcloud-trace', label: 'Traza (sin argumentos)', text: trace }] : [],
      actions: typeof reqId === 'string' ? [{ id: 'nextcloud-request', label: 'Ver esta petición', filters: { reqId } }] : [],
    };
  },
};
