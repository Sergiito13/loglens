import { describe, expect, it } from 'vitest';
import { processLogFile } from '../processing/processLogFile';
import { redisRows } from '../parsers/fixtures/redisServerFixture';

describe('Redis streaming summary', () => {
  it('counts explicit levels, physical lines and warnings over the whole file', async () => {
    const source = new Blob([redisRows.join('\r\n') + '\r\ninvalid crash dump']);
    const result = await processLogFile(source, { chunkSizeBytes: 11, maxStoredEntries: 1 });
    expect(result.parsedLines).toBe(5);
    expect(result.invalidLines).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.redisServer?.levels).toEqual({ DEBUG: 1, VERBOSE: 1, NOTICE: 2, WARNING: 1 });
    expect(result.redisServer?.roles[0]).toMatchObject({ name: 'M', count: 2, warnings: 0 });
    expect(result.redisServer?.latestWarnings[0]).toMatchObject({ line: 3, role: 'S', pid: '328' });
    expect(result.temporal?.totalDated).toBe(5);
    expect(result.temporal?.all.buckets.reduce((sum, bucket) => sum + bucket.counts.warn, 0)).toBe(1);
    expect(result.reportAnalysis).toMatchObject({ physicalLines: 6, errorCount: 0, hasZonelessDates: true });
  });

  it('bounds PID cardinality and preserves omitted totals', async () => {
    const lines = Array.from({ length: 510 }, (_, index) => String(index + 1) + ':M 25 Dec 2026 10:00:00.001 * notice');
    const result = await processLogFile(new Blob([lines.join('\n')]));
    expect(result.redisServer).toMatchObject({ events: 510, omittedProcesses: 10 });
    expect(result.redisServer?.processes).toHaveLength(12);
    expect(result.redisServer?.roles).toEqual([{ name: 'M', count: 510, warnings: 0, firstLine: 1 }]);
  });
});
