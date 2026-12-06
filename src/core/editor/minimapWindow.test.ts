import { describe, expect, it } from 'vitest';
import { collectMinimapRows, minimapWindow } from './minimapWindow';
import type { EditorPage, ExplorerLine } from './types';

const row = (number: number, related = false): ExplorerLine => ({ number, text: `line ${number}`, truncated: false, related });
const page: EditorPage = {
  blocks: [
    { kind: 'gap', first: 1, last: 6 },
    { kind: 'line', row: row(7, true) },
    { kind: 'gap', first: 8, last: 19 },
    { kind: 'line', row: row(20) },
  ],
  offset: 0, totalItems: 2, pageSize: 40, filtered: true, queryDensity: [2],
};

describe('editor detail minimap', () => {
  it('only shows loaded physical rows and preserves their real line numbers', () => {
    const result = collectMinimapRows(page, {});
    expect(result.map(({ row }) => row.number)).toEqual([7, 20]);
    expect(result.map(({ queryMatch }) => queryMatch)).toEqual([true, true]);
  });
  it('includes expanded context in order without treating it as a query match', () => {
    const result = collectMinimapRows(page, { '1-6': [row(1), row(2)], '8-19': [row(8, true)] });
    expect(result.map(({ row }) => row.number)).toEqual([1, 2, 7, 8, 20]);
    expect(result.map(({ queryMatch }) => queryMatch)).toEqual([false, false, true, false, true]);
  });
  it('does not mark ordinary related rows as search results', () => {
    const result = collectMinimapRows({ ...page, queryDensity: null }, {});
    expect(result.every(({ queryMatch }) => !queryMatch)).toBe(true);
    expect(result[0].row.related).toBe(true);
  });
  it('bounds the detail window while keeping the visible anchor and file end accessible', () => {
    const rows = Array.from({ length: 300 }, (_, i) => ({ row: row(i + 1), queryMatch: false }));
    expect(minimapWindow(rows, 1)).toHaveLength(100);
    expect(minimapWindow(rows, 180).some(({ row }) => row.number === 180)).toBe(true);
    expect(minimapWindow(rows, 300).at(-1)?.row.number).toBe(300);
    expect(minimapWindow(rows, 400).at(-1)?.row.number).toBe(300);
  });
});
