import { describe, expect, it } from 'vitest';
import { nextcloudLine } from '../parsers/fixtures/nextcloudFixture';
import { NextcloudAggregator } from './nextcloudSummary';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { processLogFile } from '../processing/processLogFile';

describe('Nextcloud diagnostic breakdowns', () => {
  const adapter = getEditorAdapter('nextcloud');
  it('counts exact native levels, correlations across levels, missing context and physical lines', async () => {
    const file = new File([
      nextcloudLine({ reqId: 'DEMO-1', app: 'files', level: 1 }), '\n',
      'malformed\n',
      nextcloudLine({ reqId: 'DEMO-12', app: 'files', level: 2 }), '\n',
      nextcloudLine({ reqId: 'DEMO-1', app: 'webdav', level: 3 }), '\n',
      nextcloudLine({ reqId: '--', app: 'no app in context', level: 4, time: '2026-12-20T15:00:00Z' }), '\n',
      nextcloudLine({ reqId: 'DEMO-2', app: 'files', level: 4, time: 'Local sin zona' }),
    ], 'nextcloud.log');
    const result = await processLogFile(file);
    const summary = result.nextcloud!;
    expect(summary).toMatchObject({ events: 5, errors: 3, warnings: 1, missingApps: 1, missingRequests: 1, undated: 1, affectedApps: 2 });
    expect(summary.requests.find(row => row.name === 'DEMO-1')).toMatchObject({ count: 2, errors: 1, warnings: 0, firstLine: 1 });
    expect(summary.apps.find(row => row.name === 'files')).toMatchObject({ count: 3, errors: 1, warnings: 1 });
    expect(summary.latestErrors.map(row => row.line)).toEqual([5,4]);
    const query = (filters: Record<string,string>) => scanMatches(file, { text: '', problem: null, filters }, adapter);
    expect(await query({ nextcloudRecord: 'valid' })).toEqual([1,3,4,5,6]);
    expect(await query({ nextcloudRecord: 'affected-app' })).toEqual([3,4,6]);
    expect(await query({ nextcloudRecord: 'missing-app' })).toEqual([5]);
    expect(await query({ nextcloudRecord: 'missing-request' })).toEqual([5]);
    expect(await query({ reqId: 'DEMO-1' })).toEqual([1,4]);
    expect(await query({ app: 'files', level: '@nextcloud-errors' })).toEqual([6]);
    expect(await query({ app: 'files', level: 'WARNING' })).toEqual([3]);
  });

  it('does not infer errors from words or invent requests, and handles empty data', () => {
    const aggregator = new NextcloudAggregator();
    expect(aggregator.result()).toMatchObject({ events: 0, requests: [], latestErrors: [] });
    aggregator.add(adapter.parser.parseLine(nextcloudLine({ level: 0, reqId: '--', app: '--', message: 'fatal error' }), 1)!);
    expect(aggregator.result()).toMatchObject({ events: 1, errors: 0, warnings: 0, missingApps: 1, missingRequests: 1, requests: [], latestErrors: [] });
  });

  it('bounds rankings while retaining complete counts', () => {
    const aggregator = new NextcloudAggregator();
    for (let i = 0; i < 550; i++) aggregator.add(adapter.parser.parseLine(nextcloudLine({ reqId: 'req-' + i, app: 'app-' + i }), i + 1)!);
    expect(aggregator.result()).toMatchObject({ events: 550, errors: 550, omittedApps: 538, omittedRequestEvents: 538, affectedApps: 500, unlistedAppEvents: 50 });
    expect(aggregator.result().requests).toHaveLength(12);
  });
});
