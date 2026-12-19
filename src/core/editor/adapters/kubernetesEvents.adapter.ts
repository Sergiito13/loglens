import { kubernetesEventsParser } from '../../logs/parsers/kubernetesEvents.parser';
import type { EditorAdapter } from './types';

/** The explorer is a physical-line view; record filters live in the dashboard. */
export const kubernetesEventsEditorAdapter: EditorAdapter = {
  format: kubernetesEventsParser.format,
  parser: kubernetesEventsParser,
  problems: [],
  filters: [],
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
