import { describe, expect, it } from 'vitest';
import {
  rebaseRecordWindow,
  recordOffset,
  recordsInWindow,
  recordViewport,
  scrollWindowStart,
} from './nginxRecordViewport';

describe('continuous records viewport', () => {
  it('only renders visible records and an overscan margin', () => {
    expect(recordViewport(1000, 44 * 80, 44 * 10, null)).toEqual({
      first: 80,
      last: 90,
      start: 72,
      end: 98,
    });
    expect(recordViewport(0, 0, 440, null)).toEqual({ first: 0, last: 0, start: 0, end: 0 });
  });

  it('keeps the expanded record as the visible anchor while scrolling through its detail', () => {
    const detail = { index: 10, height: 190 };
    expect(recordOffset(10, detail)).toBe(440);
    expect(recordOffset(11, detail)).toBe(674);
    expect(recordViewport(100, 490, 180, detail)).toMatchObject({ first: 10, last: 11 });
    expect(recordViewport(100, 674, 44, detail)).toMatchObject({ first: 11, last: 12 });
  });

  it('moves both ways without growing the scroll range and stops at the actual end', () => {
    expect(rebaseRecordWindow(0, 1000, 1_000_000, 900, 910)).toBe(500);
    expect(rebaseRecordWindow(500, 1000, 1_000_000, 94, 104)).toBe(0);
    const start = scrollWindowStart(999_999, 1_000_000);
    expect(start).toBe(999_000);
    expect(rebaseRecordWindow(start, 1000, 1_000_000, 990, 1000)).toBe(start);
    expect(recordsInWindow(scrollWindowStart(1025, 1026), 1026)).toBe(526);
    expect(scrollWindowStart(0, 1_000_000)).toBe(0);
  });
});
