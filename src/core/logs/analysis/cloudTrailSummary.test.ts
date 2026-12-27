import { describe, expect, it } from 'vitest';
import { createCloudTrailSummary } from './cloudTrailSummary';
import { cloudTrailParser } from '../parsers/cloudTrail.parser';

const sample = { eventVersion: '1.09', eventID: 'test', eventSource: 'sample.amazonaws.com', eventName: 'DescribeSample',
  awsRegion: 'example-1', eventTime: '2026-12-27T00:00:00Z', userIdentity: { type: 'IAMUser', arn: 'private' } };
describe('CloudTrail aggregates', () => {
  it('counts explicit error events separately and does not infer operation success', () => {
    const summary = createCloudTrailSummary();
    const records = cloudTrailParser.parseText!(JSON.stringify({ Records: [sample, { ...sample, errorCode: 'SampleError' }] }));
    records.entries.forEach(summary.add);
    const result = summary.finish(2);
    expect(result).toMatchObject({ events: 2, explicitErrors: 1, withoutErrorCode: 1, invalidItems: 2,
      services: [{ name: 'sample.amazonaws.com', events: 2, explicitErrors: 1 }],
      identityTypes: [{ name: 'IAMUser', events: 2, explicitErrors: 1 }] });
    expect(result.rows.map(row => row.record)).toEqual([1, 2]);
    expect(JSON.stringify(result)).not.toContain('private');
  });
  it('labels capped grouping while retaining complete event totals', () => {
    const summary = createCloudTrailSummary();
    const records = cloudTrailParser.parseText!(JSON.stringify({ Records: Array.from({ length: 501 }, (_, i) => ({ ...sample, eventName: 'Action' + i })) }));
    records.entries.forEach(summary.add);
    expect(summary.finish(0)).toMatchObject({ events: 501, omitted: { actions: 1, services: 0, identityTypes: 0 } });
  });
});

