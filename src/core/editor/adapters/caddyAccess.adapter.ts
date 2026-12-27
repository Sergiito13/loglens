import { HTTP_STATUS_FAMILIES, httpStatusFamily } from '../../logs/analysis/httpAccessOverview';
import { caddyAccessParser } from '../../logs/parsers/caddyAccess.parser';
import { CADDY_LATENCY_BANDS, caddyLatencyBand } from '../../logs/analysis/caddyAccessSummary';
import type { EditorAdapter } from './types';

export const caddyAccessEditorAdapter: EditorAdapter = {
  format: caddyAccessParser.format,
  parser: caddyAccessParser,
  problems: [],
  syntax: [],
  classifyProblem: () => null,
  filters: [
    { id: 'status', label: 'Estado HTTP', allLabel: 'Estados: todos',
      options: [...HTTP_STATUS_FAMILIES.map(value => ({ value, label: value })), { value: 'nop', label: 'NOP (0)' }],
      matches: ({ metadata }, value) => typeof metadata.status === 'number' &&
        (metadata.status === 0 ? value === 'nop' : httpStatusFamily(metadata.status) === value) },
    { id: 'duration', label: 'Latencia', allLabel: 'Todas las duraciones',
      options: [{ value: 'recorded', label: 'Duración registrada' }, ...CADDY_LATENCY_BANDS.map(b => ({ value: b.id, label: b.label }))],
      matches: ({ metadata }, value) => typeof metadata.durationMs === 'number' &&
        (value === 'recorded' || caddyLatencyBand(metadata.durationMs) === value) },
    { id: 'method', label: 'Método', allLabel: 'Todos los métodos', options: [],
      acceptsText: value => /^[!#$%&'*+.^_a-zA-Z0-9|~-]{1,32}$/u.test(value),
      matches: ({ metadata }, value) => metadata.method === value },
    { id: 'path', label: 'Ruta', allLabel: 'Todas las rutas', options: [],
      acceptsText: value => value.length > 0 && value.length <= 2048 && !/[\s\p{Cc}?#]/u.test(value),
      matches: ({ metadata }, value) => metadata.path === value },
    { id: 'host', label: 'Dominio', allLabel: 'Todos los dominios', options: [],
      acceptsText: value => value.length > 0 && value.length <= 512 && !/[\s\p{Cc}/?#@]/u.test(value),
      matches: ({ metadata }, value) => metadata.host === value.toLowerCase() },
  ],
  searchValues: ({ message, metadata }) => [message, metadata.host],
  inspect({ message, metadata, timestamp }) {
    const { status, host, path, method, durationMs, size } = metadata;
    return {
      badge: typeof status === 'number' && status !== 0
        ? { label: 'HTTP ' + status, kind: 'http-' + httpStatusFamily(status) }
        : undefined,
      message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: timestamp },
        { id: 'host', label: 'Dominio', value: host },
        { id: 'method', label: 'Método', value: method },
        { id: 'path', label: 'Ruta', value: path },
        { id: 'status', label: 'Estado HTTP', value: status === 0 ? 'NOP (0)' : status },
        { id: 'durationMs', label: 'Duración (ms)', value: durationMs },
        { id: 'size', label: 'Bytes enviados', value: size },
      ],
      actions: [],
    };
  },
};
