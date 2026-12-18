import { phpFpmSlowParser } from '../../logs/parsers/phpFpmSlow.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';

function exact(id: string, label: string, key: string, maxLength: number): EditorFilterDefinition {
  return {
    id, label, allLabel: 'Sin filtro', options: [],
    acceptsText: (value) => value.length <= maxLength && value.trim().length > 0 && !/[\n\r]/.test(value),
    matches: (entry, value) => entry.metadata[key] === value,
  };
}

export const phpFpmSlowEditorAdapter: EditorAdapter = {
  format: phpFpmSlowParser.format,
  parser: phpFpmSlowParser,
  problems: [],
  filters: [
    exact('fpmPool', 'Pool', 'pool', 128),
    exact('fpmScript', 'Script', 'script', 512),
    exact('fpmFunction', 'Primera función', 'topFunction', 512),
    exact('fpmFile', 'Primer archivo', 'topFile', 512),
    { id: 'fpmDump', label: 'Volcado', allLabel: 'Todos los volcados', options: [{ value: 'failed', label: 'Solo fallidos' }],
      matches: (entry) => entry.metadata.dumpFailed === true },
  ],
  syntax: [
    { pattern: /^\[\d{2}-[A-Z][a-z]{2}-\d{4} \d{2}:\d{2}:\d{2}(?:\.\d{6})?\]/g, kind: 'date' },
    { pattern: /\[pool [^\]\r\n]{1,128}\]/g, kind: 'level-warn' },
    { pattern: /^script_filename = /g, kind: 'level-info' },
    { pattern: /^\+\+\+ dump failed$/g, kind: 'level-error' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      badge: { label: 'Traza lenta', kind: 'level-warn' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Hora del servidor (sin zona)', value: entry.timestamp },
        { id: 'pool', label: 'Pool', value: entry.metadata.pool },
        { id: 'pid', label: 'Proceso (PID)', value: entry.metadata.pid },
      ],
      actions: [],
    };
  },
};
