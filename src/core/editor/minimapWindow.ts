import type { EditorPage, ExplorerLine } from './types';

export interface MinimapRow {
  row: ExplorerLine;
  queryMatch: boolean;
}

/** Only rows actually loaded by the editor; collapsed context is not invented. */
export function collectMinimapRows(
  page: EditorPage,
  gaps: Readonly<Record<string, ExplorerLine[]>>,
): MinimapRow[] {
  const rows: MinimapRow[] = [];
  for (const block of page.blocks) {
    if (block.kind === 'line') {
      rows.push({ row: block.row, queryMatch: page.queryDensity !== null });
    } else {
      for (const row of gaps[`${block.first}-${block.last}`] ?? []) {
        rows.push({ row, queryMatch: false });
      }
    }
  }
  return rows;
}

/** Keep the detail map bounded and include the first visible row if available. */
export function minimapWindow(
  rows: readonly MinimapRow[],
  anchor: number | null,
  limit = 100,
): readonly MinimapRow[] {
  const size = Math.max(1, Math.floor(limit));
  if (rows.length <= size) return rows;
  const found = anchor === null ? 0 : rows.findIndex(({ row }) => row.number >= anchor);
  const index = found < 0 ? rows.length - 1 : found;
  const start = Math.max(0, Math.min(rows.length - size, index - Math.floor(size / 3)));
  return rows.slice(start, start + size);
}
