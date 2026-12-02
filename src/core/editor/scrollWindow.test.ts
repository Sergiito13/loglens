import { describe, expect, it } from 'vitest';
import type { EditorPage, ExplorerLine } from './types';
import { adjacentOffset, combineWindow, extendWindow, remainingContext, retainWindowContext } from './scrollWindow';

const page = (offset: number, totalItems = 1_000_000, pageSize = 100): EditorPage => ({
  offset, totalItems, pageSize, filtered: pageSize === 40, queryDensity: null,
  blocks: [{ kind: 'line', row: { number: offset + 1, text: '', truncated: false, related: false } }],
});

describe('continuous editor window', () => {
  it('loads the next page and evicts old pages after three', () => {
    let pages = [page(0)];
    for (let offset = 100; offset <= 1000; offset += 100) pages = extendWindow(pages, page(offset), 'next');
    expect(pages.map((p) => p.offset)).toEqual([800, 900, 1000]);
    expect(combineWindow(pages).pageSize).toBe(300);
  });
  it('loads backwards without retaining the opposite edge', () => {
    const pages = extendWindow([page(300), page(400), page(500)], page(200), 'previous');
    expect(pages.map((p) => p.offset)).toEqual([200, 300, 400]);
  });
  it('stops at both file boundaries including partial last pages', () => {
    expect(adjacentOffset([page(0)], 'previous')).toBeNull();
    expect(adjacentOffset([page(999900)], 'next')).toBeNull();
    expect(combineWindow([page(100, 105)]).pageSize).toBe(5);
    expect(adjacentOffset([page(0, 0)], 'next')).toBeNull();
  });
  it('uses result offsets for filtered views and rejects noncontiguous pages', () => {
    const pages = [page(80, 999, 40)];
    expect(adjacentOffset(pages, 'previous')).toBe(40);
    expect(adjacentOffset(pages, 'next')).toBe(120);
    expect(() => extendWindow(pages, page(160, 999, 40), 'next')).toThrow();
  });
  it('discards expanded context for evicted gaps and enforces a window budget', () => {
    const line: ExplorerLine = { number: 2, text: '', truncated: false, related: false };
    const gaps = { '1-3': [line], '5-7': [line] };
    const p = { ...page(0), blocks: [{ kind: 'gap' as const, first: 5, last: 7 }] };
    expect(retainWindowContext(p, gaps)).toEqual({ '5-7': [line] });
    expect(remainingContext({ a: Array<ExplorerLine>(320).fill(line) })).toBe(0);
  });
});
