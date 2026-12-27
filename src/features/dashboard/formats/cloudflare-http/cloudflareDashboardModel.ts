import type { CloudflareHttpSummary } from '../../../../core/logs/analysis/cloudflareHttpSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { cloudflareCacheOptionValue } from '../../../../core/editor/adapters/cloudflareHttp.adapter';

export interface BreakdownRow {
  id: string;
  label: string;
  requests: number;
  filters?: EditorFilterValues;
}

function statusRows(rows: CloudflareHttpSummary['edgeStatuses'], key: 'edgeStatus' | 'originStatus'): BreakdownRow[] {
  return rows.toSorted((a, b) => b.requests - a.requests || a.status - b.status)
    .map(({ status, requests }) => ({
      id: String(status), label: 'HTTP ' + status, requests, filters: { [key]: String(status) },
    }));
}

export function cloudflareDashboardModel(s: CloudflareHttpSummary) {
  const edge4xx = s.edgeStatuses.reduce((total, row) => total + (row.status >= 400 && row.status < 500 ? row.requests : 0), 0);
  const edge5xx = s.edgeStatuses.reduce((total, row) => total + (row.status >= 500 ? row.requests : 0), 0);
  const origin5xx = s.originStatuses.reduce((total, row) => total + (row.status >= 500 ? row.requests : 0), 0);
  const edgeErrors: BreakdownRow[] = [
    { id: 'origin-5xx', label: 'El origen también devolvió 5xx', requests: s.edge5xxByOrigin.origin5xx,
      filters: { edgeStatus: '5xx', originStatus: '5xx' } },
    { id: 'origin-other', label: 'El origen devolvió otro código HTTP', requests: s.edge5xxByOrigin.otherHttpStatus,
      filters: { edgeStatus: '5xx', originStatus: 'other-http' } },
    { id: 'origin-zero', label: 'Sin respuesta HTTP del origen (0)', requests: s.edge5xxByOrigin.zeroStatus,
      filters: { edgeStatus: '5xx', originStatus: '0' } },
    { id: 'origin-missing', label: 'El registro no incluye código de origen', requests: s.edge5xxByOrigin.missingStatus,
      filters: { edgeStatus: '5xx', originStatus: 'missing' } },
  ];
  const origin: BreakdownRow[] = [
    ...statusRows(s.originStatuses, 'originStatus'),
    { id: 'zero', label: 'Sin respuesta HTTP (0)', requests: s.originZeroStatus, filters: { originStatus: '0' } },
    { id: 'missing', label: 'Sin dato de origen', requests: s.originMissingStatus, filters: { originStatus: 'missing' } },
  ];
  const cache: BreakdownRow[] = [
    ...s.cacheStatuses.map(({ status, requests }) => ({
      id: cloudflareCacheOptionValue(status), label: status, requests, filters: { cacheStatus: cloudflareCacheOptionValue(status) },
    })),
    { id: 'missing', label: 'Sin dato de caché', requests: s.cacheMissingStatus, filters: { cacheStatus: 'missing' } },
    { id: 'omitted', label: 'Estados no desglosados', requests: s.cacheOmittedStatus },
  ];
  return {
    edge4xx, edge5xx, origin5xx, edgeErrors,
    edge: statusRows(s.edgeStatuses, 'edgeStatus'),
    origin: origin.filter((row) => row.requests > 0),
    cache: cache.filter((row) => row.requests > 0),
  };
}
