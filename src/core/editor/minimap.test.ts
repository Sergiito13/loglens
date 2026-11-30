import { describe, expect, it } from 'vitest';
import { minimapPosition, minimapRange, minimapRatio } from './minimap';
import { matchDensity } from './relatedIndex';

describe('editor minimap', () => {
  it('uses the same physical ranges as the worker for uneven buckets', () => {
    const total = 17;
    const bins = 5;
    const all = matchDensity(Array.from({ length: total }, (_, i) => i + 1), total, bins);
    expect(all).toEqual(Array.from({ length: bins }, (_, i) => minimapRange(i, total, bins).size));
    expect(minimapRange(0, total, bins).first).toBe(1);
    expect(minimapRange(bins - 1, total, bins).last).toBe(total);
  });
  it('supports empty buckets in tiny files', () => {
    const ranges = Array.from({ length: 80 }, (_, i) => minimapRange(i, 3, 80));
    expect(ranges.filter((range) => range.size > 0).map((range) => range.first)).toEqual([1, 2, 3]);
    expect(minimapRatio(0, 0)).toBe(0);
  });
  it('displays the true proportion rather than a normalized maximum', () => {
    expect(minimapRatio(2250, 12500)).toBe(0.18);
    expect(minimapRatio(0, 12500)).toBe(0);
    expect(minimapRatio(12500, 12500)).toBe(1);
  });
  it('places selection markers at physical line positions', () => {
    expect(minimapPosition(1, 100)).toBe(0.5);
    expect(minimapPosition(100, 100)).toBe(99.5);
    expect(minimapPosition(1, 0)).toBe(0);
  });
});
