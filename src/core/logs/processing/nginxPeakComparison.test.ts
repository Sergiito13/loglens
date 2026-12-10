import { describe, expect, it } from 'vitest';
import { scanMatches } from '../../editor/relatedIndex';
import { nginxErrorEditorAdapter } from '../../editor/adapters/nginxError.adapter';
import { compareNginxPeak, peakComparisonRanges } from './nginxPeakComparison';

const stamp = (value: string) => Date.parse('2026-12-10T' + value + 'Z');
const line = (time: string, message: string, level = 'error') =>
  `2026/12/10 ${time} [${level}] 18#0: ${message}`;
const timeout = 'upstream timed out';

describe('Nginx peak comparison', () => {
  const peak = { start: stamp('14:10:00'), end: stamp('14:19:59') };

  it('uses adjacent windows of equal length at inclusive second boundaries', () => {
    expect(peakComparisonRanges(peak)).toMatchObject({
      previous: { from: '2026-12-10T14:00:00', through: '2026-12-10T14:09:59' },
      current: { from: '2026-12-10T14:10:00', through: '2026-12-10T14:19:59' },
    });
  });

  it('ranks increases after the retained sample and matches exact physical editor lines', async () => {
    const padding = Array.from({ length: 10_001 }, () => line('13:59:59', timeout));
    const input = new Blob([[...padding,
      line('14:00:00', 'connect() failed'),
      line('14:09:59', timeout),
      line('14:10:00', timeout + ' and connect() failed'),
      line('14:19:59', timeout),
      line('14:19:59', timeout, 'warn'),
      line('14:19:59', timeout, 'crit'),
      line('14:19:59', 'permission denied'),
      line('14:20:00', timeout),
    ].join('\r\n')]);
    const result = await compareNginxPeak(input, peak);
    expect(result.covered).toBe(true);
    expect(result.changes.map(({ id, previous, current }) => [id, previous, current]))
      .toEqual([['upstream-timeout', 1, 2], ['permission-denied', 0, 1]]);
    const editor = await scanMatches(input, {
      text: '', filters: {}, problem: 'upstream-timeout', peakRange: result.current,
    }, nginxErrorEditorAdapter);
    expect(editor).toEqual([10_004, 10_005]);
  });

  it('does not present a partial preceding window as zero', async () => {
    const input = new Blob([line('14:05:00', 'begin', 'notice') + '\n' + line('14:19:59', timeout)]);
    expect(await compareNginxPeak(input, peak)).toMatchObject({ covered: false, changes: [] });
  });

  it('supports a covered quiet window crossing midnight', async () => {
    const input = new Blob(['2026/12/09 23:59:59 [notice] 1#0: begin\n' + line('00:00:00', timeout)]);
    const result = await compareNginxPeak(input, { start: stamp('00:00:00'), end: stamp('00:00:00') });
    expect(result).toMatchObject({ covered: true, changes: [{ previous: 0, current: 1 }] });
  });
});
