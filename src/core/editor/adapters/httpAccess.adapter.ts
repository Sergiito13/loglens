import { httpStatusFamily, type HttpStatusFamily } from '../../logs/analysis/httpAccessSummary';
import { HTTP_ACCESS_METHODS, httpAccessParser } from '../../logs/parsers/httpAccess.parser';
import { isHttpAccessMethod, isHttpAccessPath } from '../../logs/analysis/httpAccessOverview';
import { httpAccessPath } from '../../logs/analysis/httpAccessRoutes';
import type { EditorAdapter } from './types';

const families: readonly HttpStatusFamily[] = ['1xx', '2xx', '3xx', '4xx', '5xx'];
const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

export const httpAccessEditorAdapter: EditorAdapter = {
  format: httpAccessParser.format,
  parser: httpAccessParser,
  problems: [],
  filters: [
    {
      id: 'method',
      label: 'Método',
      allLabel: 'Método: todos',
      options: options(HTTP_ACCESS_METHODS),
      acceptsOption: isHttpAccessMethod,
      matches: (entry, value) => entry.metadata.method === value,
    },
    {
      id: 'status',
      label: 'Código HTTP',
      allLabel: 'HTTP: todos',
      options: options([...families, ...Array.from({ length: 500 }, (_, i) => String(i + 100))]),
      matches: ({ metadata: { status } }, value) =>
        typeof status === 'number' && (value === String(status) || value === httpStatusFamily(status)),
    },
    {
      id: 'path',
      label: 'Ruta HTTP',
      allLabel: 'Todas las rutas',
      options: [],
      acceptsText: isHttpAccessPath,
      matches: (entry, value) => httpAccessPath(entry.metadata.target) === value,
    },
  ],
  syntax: [
    { pattern: /\[\d{2}\/[A-Za-z]{3}\/\d{4}:\d{2}:\d{2}:\d{2} [+-]\d{4}\]/g, kind: 'date' },
    { pattern: /^\s*(?:\d{1,3}\.){3}\d{1,3}(?=\s)|^\s*[\da-f:.]*:[\da-f:.]+(?=\s)/gi, kind: 'ip' },
    { pattern: /(?<=")(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|CONNECT|TRACE)(?= [^\s"]+)/g, kind: 'method' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    const { status, client, method, target, request, protocol, bytes, referer, userAgent, user, variant } = entry.metadata;
    return {
      badge: typeof status === 'number' ? { label: 'HTTP ' + status, kind: 'http-' + httpStatusFamily(status) } : undefined,
      message: entry.raw,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp?.replace('T', ' ').replace(/Z$/, '') },
        { id: 'client', label: 'Cliente', value: client },
        { id: 'method', label: 'Método', value: method },
        { id: 'request', label: target == null ? 'Solicitud' : 'Destino', value: target ?? request },
        { id: 'protocol', label: 'Protocolo', value: protocol },
        { id: 'bytes', label: 'Bytes', value: bytes },
        { id: 'user', label: 'Usuario', value: user },
        ...(variant === 'combined' ? [
          { id: 'referer', label: 'Referer', value: referer },
          { id: 'user-agent', label: 'User-Agent', value: userAgent },
        ] : []),
      ],
      actions: [],
    };
  },
};
