import { describe, expect, it } from 'vitest';
import { scanMatches } from './relatedIndex';
import { httpAccessEditorAdapter } from './adapters/httpAccess.adapter';
import { createHttp5xxPeakRange } from '../logs/processing/tableTimeRange';
import { processLogFile } from '../logs/processing/processLogFile';
import { buildTimelineView, findVisibleErrorPeaks } from '../logs/aggregation/temporalView';

const access = (time: string, status: number) =>
  '192.0.2.5 - - [19/Dec/2026:' + time + '] "GET /test HTTP/1.1" ' + status + ' 10';
const query = { problem: null, text: '', filters: {} };

describe('HTTP status and timeline editor', () => {
  it('filters exact status without including a different code from the same family', async () => {
    const blob = new Blob([[200, 230, 240, 250].map(s => access('08:15:00 +0000', s)).join('\n')]);
    expect(await scanMatches(blob, { ...query, filters: { status: '230' } }, httpAccessEditorAdapter)).toEqual([2]);
    expect(await scanMatches(blob, { ...query, filters: { status: '2xx' } }, httpAccessEditorAdapter)).toEqual([1, 2, 3, 4]);
  });

  it('opens only 5xx in the inclusive UTC interval, including offsets and the final second', async () => {
    const blob = new Blob([[
      access('08:14:59 +0000', 503), access('10:15:00 +0200', 502), access('08:15:01 +0000', 404),
      access('08:15:59 +0000', 503), access('08:16:00 +0000', 503),
    ].join('\n')]);
    const peakRange = createHttp5xxPeakRange(Date.UTC(2026, 11, 19, 8, 15), Date.UTC(2026, 11, 19, 8, 15, 59));
    expect(await scanMatches(blob, { ...query, peakRange }, httpAccessEditorAdapter)).toEqual([2, 4]);
  });

  it('counts exact recent requests from the last log timestamp, including unsorted entries', async () => {
    const file = new File([[
      access('08:00:00 +0000', 503), access('10:00:00 +0000', 502), access('09:00:00 +0000', 404),
      access('08:59:59 +0000', 500), access('09:59:59 +0000', 230),
    ].join('\n')], 'access.log');
    const result = await processLogFile(file);
    const view = buildTimelineView(result.temporal, '1h')!;
    expect(view.total).toBe(3);
    const [peak] = findVisibleErrorPeaks(view, { start: 0, end: 100 });
    const blob = await scanMatches(file, { ...query, peakRange: createHttp5xxPeakRange(peak.start, peak.end) }, httpAccessEditorAdapter);
    expect(blob).toEqual([2]);
  });
});
