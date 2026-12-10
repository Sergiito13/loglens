import { describe, expect, it } from 'vitest';
import { peakComparisonRanges } from './nginxPeakComparison';
import { formatNginxPeakSummary } from './nginxPeakSummary';

const peak = {
  start: Date.parse('2026-12-10T14:10:00Z'),
  end: Date.parse('2026-12-10T14:10:11Z'),
  count: 83,
};
const comparison = {
  ...peakComparisonRanges(peak),
  covered: true,
  changes: [{ id: 'upstream-timeout' as const, label: 'http://10.2.3.4/private', previous: 1, current: 72 }],
};

describe('peak clipboard summary', () => {
  it('includes the date, exact log times and error count without requesting a comparison', () => {
    expect(formatNginxPeakSummary(peak)).toBe(
      '**Nginx · Pico de errores**\n10/12/2026 · 14:10:00–14:10:11 · 83 errores',
    );
  });

  it('includes the changes using catalog names only', () => {
    expect(formatNginxPeakSummary(peak, comparison)).toContain(
      'Comparado con el tramo anterior (14:09:48–14:09:59):\n- `upstream timed out`: 1 → 72 (+71)',
    );
    expect(formatNginxPeakSummary(peak, comparison)).not.toContain('http://10.2.3.4/private');
  });

  it('omits unavailable or stale comparison data', () => {
    expect(formatNginxPeakSummary(peak, { ...comparison, covered: false })).toBe(formatNginxPeakSummary(peak));
    const other = { ...peak, start: peak.start + 12_000, end: peak.end + 12_000 };
    expect(formatNginxPeakSummary(other, comparison)).toBe(formatNginxPeakSummary(other));
  });
});
