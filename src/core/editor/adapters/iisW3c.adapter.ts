import { HTTP_STATUS_FAMILIES, httpStatusFamily } from '../../logs/analysis/httpAccessOverview';
import { iisW3cParser } from '../../logs/parsers/iisW3c.parser';
import type { EditorAdapter } from './types';

export const iisCodeKey = (status: number, substatus: number | null) => status + '.' + (substatus ?? 'missing');
export const iisCodeLabel = (status: number, substatus: number | null) => substatus === null ? String(status) : status + '.' + substatus;

export const iisW3cEditorAdapter: EditorAdapter = {
  format: iisW3cParser.format,
  parser: iisW3cParser,
  problems: [],
  syntax: [{ pattern: /^#[^\r\n]*/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [
    { id: 'status', label: 'Estado HTTP', allLabel: 'Estados: todos',
      options: HTTP_STATUS_FAMILIES.map(value => ({ value, label: value })),
      matches: ({ metadata }, value) => typeof metadata.status === 'number' && httpStatusFamily(metadata.status) === value },
    { id: 'iisCode', label: 'Código IIS', allLabel: 'Códigos IIS: todos', options: [],
      acceptsOption: value => /^[45]\d{2}\.(?:missing|0|[1-9]\d{0,2})$/u.test(value),
      matches: ({ metadata }, value) => typeof metadata.status === 'number' &&
        iisCodeKey(metadata.status, typeof metadata.substatus === 'number' ? metadata.substatus : null) === value },
  ],
  searchValues: ({ message, metadata }) => [message, typeof metadata.status === 'number' ?
    iisCodeLabel(metadata.status, typeof metadata.substatus === 'number' ? metadata.substatus : null) : null, metadata.win32Status],
  inspect({ message, metadata, timestamp }) {
    const { status, substatus, win32Status, method, path, durationMs, bytesSent } = metadata;
    return {
      badge: typeof status === 'number'
        ? { label: 'HTTP ' + iisCodeLabel(status, typeof substatus === 'number' ? substatus : null), kind: 'http-' + httpStatusFamily(status) }
        : undefined,
      message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: timestamp },
        { id: 'method', label: 'Método', value: method },
        { id: 'path', label: 'Ruta', value: path },
        { id: 'status', label: 'Estado HTTP', value: status },
        { id: 'substatus', label: 'Subestado IIS', value: substatus },
        { id: 'win32Status', label: 'Estado Win32', value: win32Status },
        { id: 'durationMs', label: 'Tiempo de IIS (ms)', value: durationMs },
        { id: 'bytesSent', label: 'Bytes enviados', value: bytesSent },
      ],
      actions: [],
    };
  },
};
