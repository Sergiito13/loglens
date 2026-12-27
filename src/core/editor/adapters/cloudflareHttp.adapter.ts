import { cloudflareHttpParser } from '../../logs/parsers/cloudflareHttp.parser';
import type { LogEntry } from '../../logs/parsers/types';
import type { EditorAdapter, EditorFilterDefinition } from './types';

const families = ['1xx', '2xx', '3xx', '4xx', '5xx'];
const codes = Array.from({ length: 500 }, (_, i) => String(i + 100));
const statusOptions = [...families, ...codes].map((value) => ({ value, label: value }));
const cachePrefix = 'reported:';
export function cloudflareCacheOptionValue(status: string): string {
  return cachePrefix + status;
}
const missing = { value: 'missing', label: 'Sin dato' };
const zero = { value: '0', label: '0 (sin respuesta HTTP)' };

function statusMatches(status: LogEntry['metadata'][string], value: string): boolean {
  return typeof status === 'number' && (String(status) === value || Math.floor(status / 100) + 'xx' === value);
}

const filters: readonly EditorFilterDefinition[] = [
  { id: 'cfRecord', label: 'Registro', allLabel: 'Todos', options: [{ value: 'valid', label: 'Solicitud válida' }],
    matches: () => true },
  { id: 'cfHost', label: 'Host', allLabel: 'Todos los hosts', options: [],
    acceptsOption: (value) => value.length > 0 && value.length <= 253 && /^[a-zA-Z0-9._:[\]-]+$/u.test(value),
    matches: ({ metadata }, value) => metadata.host === value },
  { id: 'edgeStatus', label: 'HTTP de Cloudflare', allLabel: 'Edge: todos', options: statusOptions,
    matches: ({ metadata }, value) => statusMatches(metadata.edgeStatus, value) },
  { id: 'originStatus', label: 'HTTP del origen', allLabel: 'Origen: todos',
    options: [missing, zero, { value: 'other-http', label: 'HTTP 1xx–4xx' }, ...statusOptions],
    matches: ({ metadata }, value) => value === missing.value ? metadata.originStatus === undefined :
      value === zero.value ? metadata.originStatus === 0 : value === 'other-http' ?
        typeof metadata.originStatus === 'number' && metadata.originStatus >= 100 && metadata.originStatus < 500 :
        statusMatches(metadata.originStatus, value) },
  { id: 'cacheStatus', label: 'Estado de caché', allLabel: 'Caché: todos',
    options: [missing],
    acceptsOption: (value) => value.startsWith(cachePrefix) && value.length > cachePrefix.length && value.length <= cachePrefix.length + 64,
    matches: ({ metadata }, value) => value === missing.value ? metadata.cacheStatus === undefined :
      typeof metadata.cacheStatus === 'string' && cloudflareCacheOptionValue(metadata.cacheStatus) === value },
  { id: 'rayId', label: 'Ray ID', allLabel: 'Todos los Ray ID', options: [],
    acceptsText: (value) => /^[a-fA-F0-9]{16}$/u.test(value),
    matches: ({ metadata }, value) => typeof metadata.rayId === 'string' && metadata.rayId.toLowerCase() === value.toLowerCase() },
];

export const cloudflareHttpEditorAdapter: EditorAdapter = {
  format: cloudflareHttpParser.format,
  parser: cloudflareHttpParser,
  problems: [],
  filters,
  syntax: [],
  classifyProblem: () => null,
  inspect(entry) {
    const { method, host, uri, path, rayId, edgeStatus, originStatus, cacheStatus } = entry.metadata;
    return {
      badge: typeof edgeStatus === 'number' ? { label: 'Edge ' + edgeStatus, kind: 'http-' + Math.floor(edgeStatus / 100) + 'xx' } : undefined,
      message: entry.raw,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'rayId', label: 'Ray ID', value: rayId },
        { id: 'method', label: 'Método', value: method },
        { id: 'host', label: 'Host', value: host },
        { id: 'target', label: 'Destino', value: uri ?? path },
        { id: 'edgeStatus', label: 'HTTP de Cloudflare (Edge)', value: edgeStatus },
        { id: 'originStatus', label: 'HTTP del origen', value: originStatus === 0 ? zero.label : originStatus ?? missing.label },
        { id: 'cacheStatus', label: 'Caché', value: cacheStatus ?? missing.label },
      ],
      actions: [],
    };
  },
};
