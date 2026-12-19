import type { KubernetesEventRow } from '../../../../core/logs/analysis/kubernetesEventsSummary';

export function filterKubernetesRows(
  rows: readonly KubernetesEventRow[], type: string, namespace: string, query: string,
): readonly KubernetesEventRow[] {
  const ns = namespace.trim().toLowerCase();
  const search = query.trim().toLowerCase();
  return rows.filter((row) => (!type || row.type === type) && (!ns || row.namespace.toLowerCase() === ns)
    && (!search || [row.reason, row.resource, row.message].some((value) => value.toLowerCase().includes(search))));
}
