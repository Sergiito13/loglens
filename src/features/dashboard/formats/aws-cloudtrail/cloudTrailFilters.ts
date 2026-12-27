import type { CloudTrailRow } from '../../../../core/logs/analysis/cloudTrailSummary';

export interface CloudTrailFilters {
  outcome: '' | 'error' | 'without-error';
  service: string;
  identity: string;
  query: string;
}
export function filterCloudTrailRows(rows: readonly CloudTrailRow[], filters: CloudTrailFilters): readonly CloudTrailRow[] {
  const service = filters.service.trim().toLowerCase();
  const identity = filters.identity.trim().toLowerCase();
  const query = filters.query.trim().toLowerCase();
  return rows.filter(row =>
    (!filters.outcome || (filters.outcome === 'error' ? row.errorCode.length > 0 : row.errorCode.length === 0))
    && (!service || row.service.toLowerCase() === service)
    && (!identity || row.identityType.toLowerCase() === identity)
    && (!query || [row.action, row.errorCode, row.region].some(value => value.toLowerCase().includes(query))));
}

