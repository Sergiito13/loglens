import { describe, expect, it } from 'vitest';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { SPRING_BOOT_GROUP_LIMIT, SpringBootDashboardAggregator } from './springBootDashboardSummary';

function row(time: string, level: string, logger: string, message: string) {
  return time + ' ' + level + ' 1245 --- [orders] [main] ' + logger + ' : ' + message;
}

describe('Spring Boot dashboard summary', () => {
  it('counts entire-file events, keeps time bases separate, and opens exact ranking matches', async () => {
    const file = new Blob([[
      row('2026-12-13T14:00:00.500+01:00', 'ERROR', 'com.example.Payment', 'Failed'),
      'java.lang.IllegalStateException: Rejected',
      '\tat com.example.Payment.run(Payment.java:42)',
      'Caused by: java.net.ConnectException: Unavailable',
      row('2026-12-13T13:00:01.100Z', 'WARN', 'com.example.Payment', 'Retry'),
      row('2026-12-13 12:00:01.001', 'ERROR', 'com.example.Payment', 'Failed again'),
      'java.lang.IllegalStateException: Failed',
      row('2026-12-13T13:00:03.005Z', 'ERROR', 'com.example.Orders', 'Could not save'),
      row('2026-12-13T13:00:02.500Z', 'INFO', 'com.example.Orders', 'Ready'),
    ].join('\r\n')]);
    const result = await processLogFile(file, { maxStoredEntries: 0, chunkSizeBytes: 19 });
    expect(result.entries).toEqual([]);
    expect(result.levelCounts).toEqual({ ERROR: 3, WARN: 1, INFO: 1 });
    const dashboard = result.springBoot?.dashboard;
    expect(dashboard?.exceptions.groups).toEqual([{ name: 'java.lang.IllegalStateException', count: 2 }]);
    expect(dashboard?.loggers.groups).toEqual([
      { name: 'com.example.Payment', count: 2 }, { name: 'com.example.Orders', count: 1 },
    ]);
    const utc = Date.parse('2026-12-13T13:00:00Z');
    expect(dashboard?.trends).toEqual([
      { clock: 'utc', stepMs: 1000, buckets: [
        { time: utc, errors: 1, warnings: 0 },
        { time: utc + 1000, errors: 0, warnings: 1 },
        { time: utc + 2000, errors: 0, warnings: 0 },
        { time: utc + 3000, errors: 1, warnings: 0 },
      ] },
      { clock: 'wall', stepMs: 1000, buckets: [
        { time: Date.parse('2026-12-13T12:00:01Z'), errors: 1, warnings: 0 },
      ] },
    ]);
    const adapter = getEditorAdapter('spring-boot');
    const query = { problem: null, text: '' };
    expect(await scanMatches(file, { ...query, filters: { level: 'ERROR', logger: 'com.example.Payment' } }, adapter)).toEqual([1, 6]);
    expect(await scanMatches(file, { ...query, filters: { level: 'ERROR', exceptionClass: 'java.lang.IllegalStateException' } }, adapter)).toEqual([1, 6]);
  });

  it('merges wide or out-of-order time ranges without losing errors, and reports bounded rankings', () => {
    const aggregator = new SpringBootDashboardAggregator();
    const add = (logger: string, exceptionClass: string, timestamp: string, level = 'ERROR') => {
      aggregator.add({ format: 'spring-boot', lineNumber: 1, raw: '', message: '', level, timestamp, metadata: { logger, exceptionClass } });
    };
    for (let i = 0; i < SPRING_BOOT_GROUP_LIMIT + 10; i++) {
      add('sample.Worker' + i, 'sample.Exception' + i, new Date(Date.UTC(2026, 11, 12, 0, i)).toISOString());
    }
    add('sample.Worker0', 'sample.Exception0', '2024-01-02T00:01:00.100Z');
    add('sample.Worker1', 'sample.Exception1', '2026-01-01T00:00:00.001Z', 'WARN');
    const { trends, loggers, exceptions } = aggregator.result();
    expect(loggers.omittedEvents).toBe(10);
    expect(exceptions.omittedEvents).toBe(10);
    expect(loggers.groups).toHaveLength(10);
    expect(loggers.groups[0]).toEqual({ name: 'sample.Worker0', count: 2 });
    expect(trends[0].buckets.length).toBeLessThanOrEqual(64);
    expect(trends[0].buckets.reduce((sum, b) => sum + b.errors + b.warnings, 0)).toBe(SPRING_BOOT_GROUP_LIMIT + 12);
  });

  it('distinguishes a valid INFO-only file from a file containing errors', async () => {
    const line = row('2026-12-13T13:00:00.013Z', 'INFO', 'com.example.Orders', 'Ready');
    const result = await processLogFile(new Blob([line]));
    expect(result.springBoot?.dashboard).toEqual({
      loggers: { groups: [], omittedEvents: 0 }, exceptions: { groups: [], omittedEvents: 0 }, trends: [], spring: { threads: [], omittedThreads: 0, latest: [] },
    });
  });
});
