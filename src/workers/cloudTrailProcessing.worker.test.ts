import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloudTrailRecord, cloudTrailSample } from '../core/logs/parsers/fixtures/cloudTrailFixture';
import { MAX_CLOUDTRAIL_BYTES } from '../core/logs/parsers/cloudTrail.parser';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';
afterEach(() => vi.unstubAllGlobals());

describe('CloudTrail whole-document processing', () => {
  it('uses the real worker and retains anchors without sensitive raw previews', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const mock = {
        onmessage: null as ((request: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', mock);
      void import('./logProcessing.worker').then(() => mock.onmessage!({ data: {
        type: 'start', file: new File([cloudTrailSample], 'cloudtrail.json'), options: {},
      } }), reject);
    });
    if (response.type !== 'completed') throw new Error(JSON.stringify(response));
    expect(response.result).toMatchObject({
      format: 'aws-cloudtrail', levelCounts: { AUDIT: 1, ERROR: 1 },
      cloudTrail: { events: 2, explicitErrors: 1, withoutErrorCode: 1, invalidItems: 1 },
    });
    expect(response.result.cloudTrail?.rows.map(row => row.record)).toEqual([1, 3]);
    expect(response.result.entries[1].lineNumber).toBe(response.result.cloudTrail?.rows[1].line);
    expect(JSON.stringify(response.result)).not.toContain('private-test-');
  });
  it('uses normalized report, not literal identity or payload context', async () => {
    const file = new File([cloudTrailSample], 'cloudtrail.json');
    const result = await processLogFile(file);
    const report = await collectReportData(file, result);
    expect(report.analysis).toMatchObject({ errorCount: 1, physicalLines: cloudTrailSample.split('\n').length });
    expect(report.context).toEqual([]);
    const markdown = generateMarkdownReport(report);
    expect(markdown).toContain('SampleDenied');
    expect(markdown).not.toContain('private-test-');
  });
  it('processes 50,000 compact records with bounded preview and exact record ordinal', async () => {
    const count = 50_000;
    const record = { eventVersion: '1.1', eventID: 'e', eventSource: 'sample.amazonaws.com', eventName: 'ReadExample',
      awsRegion: 'example-1', eventTime: '2026-12-27T00:00:00Z', userIdentity: { type: 'IAMUser' } };
    const blob = new File([JSON.stringify({ Records: Array(count).fill(record) })], 'large.json');
    expect(blob.size).toBeLessThan(MAX_CLOUDTRAIL_BYTES);
    const result = await processLogFile(blob, { maxStoredEntries: 3 });
    expect(result.entries).toHaveLength(3);
    expect(result.cloudTrail).toMatchObject({ events: count, explicitErrors: 0, withoutErrorCode: count, invalidItems: 0 });
    expect(result.cloudTrail?.rows.at(-1)).toMatchObject({ record: count, line: 1, endLine: 1 });
    expect(result.truncatedEntries).toBe(true);
  }, 20_000);
  it('rejects oversized and NDJSON and leaves other structured formats intact', async () => {
    const over = new File([cloudTrailSample, ' '.repeat(MAX_CLOUDTRAIL_BYTES)], 'large.json');
    await expect(processLogFile(over)).rejects.toThrow('16 MiB');
    await expect(processLogFile(new File([cloudTrailSample], 'cloudtrail.ndjson'))).rejects.toThrow('no un registro NDJSON');
    await expect(processLogFile(new File([JSON.stringify(cloudTrailRecord)], 'event.json'))).rejects.toThrow();
    const docker = new File(['{"log":"fixture","stream":"stdout","time":"2026-12-27T00:00:00Z"}'], 'docker.json');
    expect((await processLogFile(docker)).format).toBe('docker-json-file');
  });
});

