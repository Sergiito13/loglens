import { describe, expect, it } from 'vitest';
import type { EditorPage } from './types';
import { clampItem, itemFromRatio, itemPageOffset, itemRatio, windowItemOrdinals } from './globalScroll';

const row = (number: number): EditorPage['blocks'][number] => ({ kind: 'line', row: { number, text: '', related: true, truncated: false } });
const page: EditorPage = {
  blocks: [{ kind: 'gap', first: 71, last: 79 }, row(80), { kind: 'gap', first: 81, last: 99 }, row(100), { kind: 'gap', first: 101, last: 200 }],
  offset: 40, totalItems: 42, pageSize: 2, filtered: true, queryDensity: null,
};

describe('global editor scrolling', () => {
  it('maps both ends of a million-item file exactly', () => {
    expect(itemFromRatio(0, 1_000_000)).toBe(0);
    expect(itemFromRatio(1, 1_000_000)).toBe(999_999);
    expect(itemRatio(999_999, 1_000_000)).toBe(1);
  });
  it('clamps out-of-range values and handles empty or single-item results', () => {
    expect(itemFromRatio(-0.2, 100)).toBe(0);
    expect(itemFromRatio(1.2, 100)).toBe(99);
    expect(itemFromRatio(0.5, 0)).toBe(0);
    expect(itemRatio(0, 1)).toBe(0);
    expect(clampItem(NaN, 100)).toBe(0);
  });
  it('round-trips an item position without depending on pixel height', () => {
    for (const item of [0, 1, 99, 500_000, 999_999]) {
      expect(itemFromRatio(itemRatio(item, 1_000_000), 1_000_000)).toBe(item);
    }
  });
  it('aligns a target with its underlying raw or filtered page', () => {
    expect(itemPageOffset(999_999, 1_000_000, 100)).toBe(999_900);
    expect(itemPageOffset(137, 200, 40)).toBe(120);
    expect(itemPageOffset(1000, 42, 40)).toBe(40);
    expect(() => itemPageOffset(0, 1, 0)).toThrow();
  });
  it('assigns query ordinals independently of physical line numbers and folded gaps', () => {
    expect(windowItemOrdinals(page)).toEqual([40, 40, 41, 41, 41]);
    expect(windowItemOrdinals({ ...page, blocks: [row(100), row(101)], offset: 99, totalItems: 200, filtered: false })).toEqual([99, 100]);
    expect(windowItemOrdinals({ ...page, blocks: [], totalItems: 0 })).toEqual([]);
  });
});
