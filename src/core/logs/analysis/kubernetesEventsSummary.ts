import type { LogEntry } from '../parsers/types';

export type KubernetesEventGroup = { name: string; events: number; occurrences: number; filterValue: string };
type Group = KubernetesEventGroup;
export const kubernetesResourceKey = (entry: LogEntry) => JSON.stringify([String(entry.metadata.namespace), String(entry.metadata.resourceKind), String(entry.metadata.resourceName)]);
export const kubernetesNamespaceKey = (entry: LogEntry) => JSON.stringify(String(entry.metadata.namespace));
export type KubernetesEventRow = {
  line: number; timestamp: string | null; type: string; reason: string; namespace: string;
  resource: string; message: string; occurrences: number;
};

export interface KubernetesEventsSummary {
  events: number;
  warnings: number;
  normal: number;
  warningOccurrences: number;
  repeatedWarnings: number;
  affectedResources: number;
  occurrences: number;
  invalidItems: number;
  reasons: Group[];
  namespaces: Group[];
  resources: Group[];
  rows: KubernetesEventRow[];
}

export function createKubernetesEventsSummary() {
  const reasons = new Map<string, Group>();
  const namespaces = new Map<string, Group>();
  const resources = new Map<string, Group>();
  const rows: KubernetesEventRow[] = [];
  let warnings = 0;
  let normal = 0;
  let warningOccurrences = 0;
  let repeatedWarnings = 0;
  let occurrences = 0;
  function group(groups: Map<string, Group>, name: string, count: number, filterValue = name) {
    const current = groups.get(filterValue);
    if (current) {
      current.events++;
      current.occurrences = addCount(current.occurrences, count);
    } else groups.set(filterValue, { name, events: 1, occurrences: count, filterValue });
  }
  function top(groups: Map<string, Group>): Group[] {
    return [...groups.values()].sort((a, b) => b.occurrences - a.occurrences || b.events - a.events || a.name.localeCompare(b.name)).slice(0, 10);
  }
  return {
    add(entry: LogEntry) {
      const row = {
        line: entry.lineNumber, timestamp: entry.timestamp, type: entry.level,
        reason: String(entry.metadata.reason), namespace: String(entry.metadata.namespace),
        resource: String(entry.metadata.resourceKind) + '/' + String(entry.metadata.resourceName),
        message: entry.message.slice(0, 512), occurrences: Number(entry.metadata.occurrences),
      };
      rows.push(row);
      occurrences = addCount(occurrences, row.occurrences);
      if (row.type === 'Normal') normal++;
      if (row.type === 'Warning') {
        warningOccurrences = addCount(warningOccurrences, row.occurrences);
        if (row.occurrences > 1) repeatedWarnings++;
        warnings++;
        group(reasons, row.reason, row.occurrences);
        group(namespaces, row.namespace || '(sin namespace)', row.occurrences, kubernetesNamespaceKey(entry));
        group(resources, row.namespace ? row.namespace + ' · ' + row.resource : row.resource, row.occurrences, kubernetesResourceKey(entry));
      }
    },
    finish(invalidItems: number): KubernetesEventsSummary {
      return { events: rows.length, warnings, normal, warningOccurrences, repeatedWarnings, affectedResources: resources.size, occurrences, invalidItems, rows,
        reasons: top(reasons), namespaces: top(namespaces), resources: top(resources) };
    },
  };
}

function addCount(a: number, b: number): number {
  return Math.min(Number.MAX_SAFE_INTEGER, a + b);
}
