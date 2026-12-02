import type { EditorPage } from './types';

/** A global item is a physical line in raw mode, or a match in filtered mode. */
export function clampItem(item: number, total: number): number {
  return Math.max(0, Math.min(Math.max(0, total - 1), Number.isFinite(item) ? Math.round(item) : 0));
}

export function itemFromRatio(ratio: number, total: number): number {
  return clampItem(Math.max(0, Math.min(1, ratio)) * Math.max(0, total - 1), total);
}

export function itemRatio(item: number, total: number): number {
  return total > 1 ? clampItem(item, total) / (total - 1) : 0;
}

export function itemPageOffset(item: number, total: number, pageSize: number): number {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) throw new RangeError('Invalid page size');
  return Math.floor(clampItem(item, total) / pageSize) * pageSize;
}

/** Gaps share the ordinal of the next result (or the final result for trailing context). */
export function windowItemOrdinals(page: EditorPage): number[] {
  let item = page.offset;
  return page.blocks.map((block) => {
    const ordinal = clampItem(item, page.totalItems);
    if (block.kind === 'line') item++;
    return ordinal;
  });
}
