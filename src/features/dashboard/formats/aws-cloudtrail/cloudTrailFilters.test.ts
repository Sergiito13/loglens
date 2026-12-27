import { describe, expect, it } from 'vitest';
import { filterCloudTrailRows } from './cloudTrailFilters';
import type { CloudTrailRow } from '../../../../core/logs/analysis/cloudTrailSummary';

const rows: CloudTrailRow[] = [
  { record: 1, line: 2, endLine: 10, timestamp: '2026-12-27T00:00:00.000Z', service: 'sample.amazonaws.com', action: 'ReadSample', errorCode: '', identityType: 'IAMUser', region: 'fixture' },
  { record: 2, line: 11, endLine: 20, timestamp: '2026-12-27T00:00:00.000Z', service: 'sample.amazonaws.com', action: 'ReadSample', errorCode: 'SampleDenied', identityType: 'AssumedRole', region: 'fixture' },
];
describe('CloudTrail table filters', () => {
  it('combines exact service and type with explicit error and text', () => {
    expect(filterCloudTrailRows(rows, { service: 'SAMPLE.AMAZONAWS.COM', identity: 'assumedrole', outcome: 'error', query: 'denied' })).toEqual([rows[1]]);
    expect(filterCloudTrailRows(rows, { service: 'sample', identity: '', outcome: '', query: '' })).toEqual([]);
    expect(filterCloudTrailRows(rows, { service: '', identity: '', outcome: 'without-error', query: '' })).toEqual([rows[0]]);
  });
});

