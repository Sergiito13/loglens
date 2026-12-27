import { kubernetesNamespaceKey, kubernetesResourceKey } from '../../logs/analysis/kubernetesEventsSummary';
import { kubernetesEventsParser } from '../../logs/parsers/kubernetesEvents.parser';
import type { EditorAdapter } from './types';

function validJsonKey(value: string, tuple = false): boolean {
  if (value.length > 5000) return false;
  try {
    const data: unknown = JSON.parse(value);
    return JSON.stringify(data) === value && (tuple
      ? Array.isArray(data) && data.length === 3 && data.every(item => typeof item === 'string' && item.length <= 253)
      : typeof data === 'string' && data.length <= 253);
  } catch { return false; }
}

/** Filters resolve complete JSON objects and select their original physical lines. */
export const kubernetesEventsEditorAdapter: EditorAdapter = {
  format: kubernetesEventsParser.format,
  parser: kubernetesEventsParser,
  problems: [],
  filters: [
    { id: 'kubeEventLine', label: 'Línea de evento', allLabel: 'Todas las líneas', options: [],
      acceptsOption: value => /^\d{1,8}$/u.test(value) && Number(value) > 0,
      matches: (entry, value) => entry.lineNumber === Number(value) },
    { id: 'kubeType', label: 'Tipo de evento', allLabel: 'Todos', options: [{ value: 'event', label: 'Eventos válidos' }, { value: 'Warning', label: 'Warning' }, { value: 'Normal', label: 'Normal' }, { value: 'other', label: 'Otros tipos' }],
      matches: (entry, value) => value === 'event' || (value === 'other' ? entry.level !== 'Warning' && entry.level !== 'Normal' : entry.level === value) },
    { id: 'kubeReason', label: 'Motivo', allLabel: 'Todos', options: [], acceptsOption: value => value.length > 0 && value.length <= 128,
      matches: (entry, value) => entry.metadata.reason === value },
    { id: 'kubeNamespace', label: 'Namespace (JSON)', allLabel: 'Todos', options: [], acceptsOption: value => validJsonKey(value),
      matches: (entry, value) => kubernetesNamespaceKey(entry) === value },
    { id: 'kubeResource', label: 'Objeto (JSON)', allLabel: 'Todos', options: [], acceptsOption: value => validJsonKey(value, true),
      matches: (entry, value) => kubernetesResourceKey(entry) === value },
    { id: 'kubeRepeat', label: 'Repeticiones', allLabel: 'Todas', options: [{ value: 'repeated', label: 'Más de una ocurrencia' }],
      matches: (entry, value) => value === 'repeated' && Number(entry.metadata.occurrences) > 1 },
  ],
  searchValues: entry => [entry.message, entry.metadata.reason, entry.metadata.namespace, entry.metadata.resourceKind, entry.metadata.resourceName, entry.level],
  syntax: [
    { pattern: /"[^"\\]+"(?=\s*:)/g, kind: 'level-info' },
    { pattern: /"Warning"/g, kind: 'level-warn' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return { badge: { label: entry.level, kind: entry.level === 'Warning' ? 'level-warn' : 'level-info' },
      message: entry.message, fields: [
        { id: 'namespace', label: 'Namespace', value: entry.metadata.namespace },
        { id: 'reason', label: 'Motivo', value: entry.metadata.reason },
        { id: 'occurrences', label: 'Ocurrencias', value: entry.metadata.occurrences },
      ], actions: [] };
  },
};
