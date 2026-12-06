import type { EditorPage, ExplorerLine } from './types';

export type WindowDirection = 'previous' | 'next';
export const MAX_WINDOW_PAGES = 3;
export const MAX_WINDOW_CONTEXT = 320;

/** Offsets count query results (or physical lines in the unfiltered file). */
export function adjacentOffset(pages: readonly EditorPage[], direction: WindowDirection): number | null {
  if (!pages.length) return null;
  const first = pages[0];
  const last = pages[pages.length - 1];
  if (direction === 'previous') return first.offset > 0 ? Math.max(0, first.offset - first.pageSize) : null;
  const next = last.offset + last.pageSize;
  return next < last.totalItems ? next : null;
}

/** Keep contiguous pages and evict from the opposite edge. */
export function extendWindow(pages: readonly EditorPage[], incoming: EditorPage, direction: WindowDirection): EditorPage[] {
  if (!pages.length) return [incoming];
  if (adjacentOffset(pages, direction) !== incoming.offset ||
      incoming.totalItems !== pages[0].totalItems || incoming.filtered !== pages[0].filtered ||
      incoming.pageSize !== pages[0].pageSize) {
    throw new Error('La ventana de registros no es contigua.');
  }
  const next = direction === 'next' ? [...pages, incoming] : [incoming, ...pages];
  return direction === 'next' ? next.slice(-MAX_WINDOW_PAGES) : next.slice(0, MAX_WINDOW_PAGES);
}

export function combineWindow(pages: readonly EditorPage[]): EditorPage {
  if (!pages.length) return { blocks: [], offset: 0, totalItems: 0, pageSize: 0, filtered: true, queryDensity: null };
  const first = pages[0];
  const last = pages[pages.length - 1];
  return { ...first, blocks: pages.flatMap((page) => page.blocks), pageSize: Math.min(last.totalItems, last.offset + last.pageSize) - first.offset };
}

export function retainWindowContext(page: EditorPage, gaps: Record<string, ExplorerLine[]>): Record<string, ExplorerLine[]> {
  const retained: Record<string, ExplorerLine[]> = {};
  for (const block of page.blocks) {
    if (block.kind !== 'gap') continue;
    const key = `${block.first}-${block.last}`;
    if (gaps[key]) retained[key] = gaps[key];
  }
  return retained;
}

export function remainingContext(gaps: Readonly<Record<string, ExplorerLine[]>>): number {
  return Math.max(0, MAX_WINDOW_CONTEXT - Object.values(gaps).reduce((sum, rows) => sum + rows.length, 0));
}
