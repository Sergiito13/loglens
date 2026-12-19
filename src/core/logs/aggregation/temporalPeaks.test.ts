import { expect, it } from 'vitest';
import { parseNginxErrorLine } from '../parsers/nginxError.parser';
import { nginxErrorEditorAdapter } from '../../editor/adapters/nginxError.adapter';
import { scanMatches } from '../../editor/relatedIndex';
import { createErrorPeakRange } from '../processing/tableTimeRange';
import { LogTimeAggregator } from './LogTimeAggregator';
import { buildTimelineView, findVisibleErrorPeaks, type TimelineView } from './temporalView';

const full = { start: 0, end: 100 };

it('ranks only errors within the visible zoom and visits tied bins newest first', () => {
  const view: TimelineView = {
    times: [0, 60_000, 120_000, 180_000], labels: [], stepMs: 60_000,
    start: 3000, end: 182_000, total: 130,
    bins: [7, 2, 0, 7].map((error) => ({ error, warn: 100, critical: 0, other: 0 })),
  };
  expect(findVisibleErrorPeaks(view, full)).toEqual([
    { index: 3, start: 180_000, end: 182_000, count: 7 },
    { index: 0, start: 3000, end: 59_000, count: 7 },
  ]);
  expect(findVisibleErrorPeaks(view, { start: 27, end: 72 })).toEqual([
    { index: 1, start: 60_000, end: 119_000, count: 2 },
  ]);
  expect(findVisibleErrorPeaks(view, { start: 65, end: 70 })).toEqual([]);
});

it('opens only the exact recent error bucket in the editor', async () => {
  const lines = [
    '2026/12/06 22:00:00 [info] 1#0: before recent window',
    '2026/12/06 23:00:36 [error] 1#0: one second before recent window',
    '2026/12/06 23:00:37 [error] 1#0: target at first second',
    '2026/12/06 23:00:38 [error] 1#0: another error',
    '2026/12/06 23:00:39 [warn] 1#0: target warning',
    '2026/12/06 23:00:40 [crit] 1#0: target critical',
    '2026/12/07 00:00:37 [error] 1#0: last timestamp',
  ];
  const aggregator = new LogTimeAggregator();
  lines.forEach((line, i) => aggregator.add(parseNginxErrorLine(line, i + 1)!));
  const view = buildTimelineView(aggregator.result(), '1h')!;
  const [peak] = findVisibleErrorPeaks(view, full);
  const range = createErrorPeakRange(peak.start, peak.end);
  expect(range.from).toBe('2026-12-06T23:00:37');
  const file = new Blob([lines.join('\n')]);
  const query = { problem: null, text: '', filters: {}, peakRange: range };
  const linesInPeak = await scanMatches(file, query, nginxErrorEditorAdapter);
  expect(linesInPeak).toHaveLength(peak.count);
  expect(linesInPeak).toEqual([3, 4]);
  expect(await scanMatches(file, { ...query, text: 'target' }, nginxErrorEditorAdapter)).toEqual([3]);
  expect(await scanMatches(file, { ...query, filters: { severity: 'warn' } }, nginxErrorEditorAdapter)).toEqual([]);
});

it('keeps individual and grouped critical severity filters in the editor', async () => {
  const levels = ['warn', 'crit', 'error', 'alert', 'emerg'];
  const file = new Blob([levels.map((level) => '2026/12/06 23:00:37 [' + level + '] 1#0: example').join('\n')]);
  const query = { problem: null, text: '', filters: { severity: 'critical' } };
  expect(await scanMatches(file, query, nginxErrorEditorAdapter)).toEqual([2, 4, 5]);
  expect(await scanMatches(file, { ...query, filters: { severity: 'warn' } }, nginxErrorEditorAdapter)).toEqual([1]);
});
