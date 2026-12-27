import { describe, expect, it } from 'vitest';
import { JoomlaAggregator } from './joomlaSummary';
import { acceptsJoomlaIncidentKey, acceptsJoomlaWindow } from './joomlaDiagnostics';
import { joomlaHeader, joomlaSample } from '../parsers/fixtures/joomlaFixture';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { buildJoomlaIncidentBuckets } from '../../../features/dashboard/formats/joomla/joomlaDashboardModel';
import { collectReportData } from '../report/collectReportData';

const row = (time: string, level: string, category: string, message: string) => [time, level, '-', category, message].join('\t');
const start = '2026-12-27T09:00:00Z';
const end = '2026-12-27T09:00:02Z';
const fileFor = (...rows: string[]) => new File([joomlaHeader + '\n' + rows.join('\n')], 'error.php');
const match = (file: Blob, filters: Record<string, string>) => scanMatches(file, { problem: null, text: '', filters }, getEditorAdapter('joomla'));

describe('Joomla diagnostic dashboard data', () => {
  it('groups exact messages only within native priority and category, and preserves original interleaved rows', async () => {
    const message = 'Synthetic incident with\ttab';
    const file = fileFor(
      row(end, 'ERROR', 'database', message),
      row(start, 'WARNING', 'database', message),
      row(start, 'ERROR', 'database', message),
      row(end, 'ERROR', 'mail', message),
      row(end, 'INFO', 'database', 'Synthetic error word, no error'),
      'bad record',
      row(end, 'WARNING', '-', 'Warning without category'),
    );
    const result = await processLogFile(file, { maxStoredEntries: 0, chunkSizeBytes: 9 });
    const summary = result.joomla!;
    expect(result.invalidLines).toBe(1);
    expect(summary).toMatchObject({ events: 6, errors: 3, warnings: 2, missingCategories: 1, omittedIncidents: 0 });
    expect(summary.categories).toContainEqual({ name: 'database', count: 4, errors: 2, warnings: 1, firstLine: 6 });
    expect(summary.incidents).toHaveLength(4);
    const group = summary.incidents[0];
    expect(group).toMatchObject({ level: 'ERROR', category: 'database', message, count: 2, firstLine: 6, lastLine: 8, firstTime: '2026-12-27T09:00:00.000Z', lastTime: '2026-12-27T09:00:02.000Z' });
    expect(acceptsJoomlaIncidentKey(group.key)).toBe(true);
    expect(await match(file, { joomlaIncident: group.key })).toEqual([6, 8]);
    expect(await match(file, { category: 'database', level: '@joomla-errors' })).toEqual([6, 8]);
    expect(await match(file, { category: 'database', level: 'WARNING' })).toEqual([7]);
    expect(await match(file, { joomlaRecord: 'missing-category' })).toEqual([12]);
    expect(await match(file, { joomlaRecord: 'valid' })).toEqual([6, 7, 8, 9, 10, 12]);
    expect(await match(file, { joomlaRecord: 'other' })).toEqual([10]);
    const utc = Date.parse(start);
    expect(await match(file, { joomlaRecord: 'incident', joomlaWindow: utc + ':' + (utc + 2000) })).toEqual([7, 8]);
    expect(summary.latestErrors[0]).toMatchObject({ line: 9, category: 'mail' });
    const report = await collectReportData(file, result);
    expect(report.analysis).toMatchObject({ errorCount: 3 });
  });

  it('keeps bounded, exact rankings without counting long or overflow messages as the same incident', async () => {
    const rows = Array.from({ length: 502 }, (_, index) => row(start, 'ERROR', 'demo', 'Synthetic distinct ' + index));
    rows.push(row(start, 'ERROR', 'demo', 'x'.repeat(1025)));
    rows.push(row(end, 'ERROR', 'demo', 'Synthetic distinct 0'));
    const summary = (await processLogFile(fileFor(...rows), { maxStoredEntries: 0 })).joomla!;
    expect(summary).toMatchObject({ events: 504, errors: 504, omittedIncidents: 3 });
    expect(summary.incidents).toHaveLength(12);
    expect(summary.incidents[0]).toMatchObject({ count: 2, message: 'Synthetic distinct 0' });
  });

  it('supports empty and clean summaries, rejects malformed-only imports, and validates filter values', async () => {
    expect(new JoomlaAggregator().result()).toMatchObject({ events: 0, errors: 0, warnings: 0, incidents: [], latestErrors: [] });
    const file = fileFor(row(start, 'INFO', '-', 'Error word in an informational message'), row(end, 'NOTICE', 'system', 'Done'));
    expect((await processLogFile(file)).joomla).toMatchObject({ events: 2, errors: 0, warnings: 0, incidents: [], missingCategories: 1 });
    await expect(processLogFile(fileFor('malformed record'))).rejects.toThrow();
    expect(acceptsJoomlaIncidentKey(JSON.stringify(['INFO', 'database', 'Error']))).toBe(false);
    expect(acceptsJoomlaIncidentKey('not a key')).toBe(false);
    expect(acceptsJoomlaWindow('2000:1000')).toBe(false);
    expect(acceptsJoomlaWindow('1000:2000')).toBe(true);
    const original = new File([joomlaSample], 'error.php');
    expect(await match(original, { level: '@joomla-errors' })).toEqual([7, 10]);
  });

  it('coalesces UTC activity with empty intervals and exact half-open boundaries', () => {
    const series = { stepMs: 1000, buckets: [
      { time: 1000, counts: { error: 1, warn: 0, critical: 0, other: 2 } },
      { time: 4000, counts: { error: 0, warn: 1, critical: 1, other: 0 } },
    ] };
    expect(buildJoomlaIncidentBuckets(series)).toEqual([
      { start: 1000, end: 2000, errors: 1, warnings: 0 }, { start: 2000, end: 3000, errors: 0, warnings: 0 },
      { start: 3000, end: 4000, errors: 0, warnings: 0 }, { start: 4000, end: 5000, errors: 1, warnings: 1 },
    ]);
    const long = { stepMs: 1000, buckets: Array.from({ length: 130 }, (_, index) => ({ time: index * 1000, counts: { error: 1, warn: 1, critical: 0, other: 0 } })) };
    const graph = buildJoomlaIncidentBuckets(long);
    expect(graph.length).toBeLessThanOrEqual(64);
    expect(graph.reduce((sum, bucket) => sum + bucket.errors + bucket.warnings, 0)).toBe(260);
  });
});
