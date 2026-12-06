export const RECORD_ROW_HEIGHT = 44;
const WINDOW_ROWS = 1000;
const WINDOW_STEP = 500;
const WINDOW_MARGIN = 100;
const OVERSCAN = 8;

type Detail = { index: number; height: number } | null;

export function recordOffset(index: number, detail: Detail) {
  return index * RECORD_ROW_HEIGHT + (detail && index > detail.index ? detail.height : 0);
}

function recordAt(offset: number, count: number, detail: Detail) {
  const detailStart = detail ? (detail.index + 1) * RECORD_ROW_HEIGHT : 0;
  if (detail && offset >= detailStart && offset < detailStart + detail.height) return detail.index;
  const precedingDetail = detail && offset >= detailStart ? detail.height : 0;
  return Math.max(
    0,
    Math.min(count - 1, Math.floor((offset - precedingDetail) / RECORD_ROW_HEIGHT)),
  );
}

export function recordViewport(count: number, top: number, height: number, detail: Detail) {
  const first = recordAt(top, count, detail);
  const last = count === 0 ? 0 : recordAt(top + Math.max(0, height - 1), count, detail) + 1;
  return {
    first,
    last,
    start: Math.max(0, first - OVERSCAN),
    end: Math.min(count, last + OVERSCAN),
  };
}

export function recordsInWindow(start: number, total: number) {
  return Math.max(0, Math.min(WINDOW_ROWS, total - start));
}

export function scrollWindowStart(anchor: number, total: number) {
  const lastStart = Math.max(0, Math.ceil((total - WINDOW_ROWS) / WINDOW_STEP) * WINDOW_STEP);
  return Math.max(
    0,
    Math.min(lastStart, Math.floor((anchor - WINDOW_MARGIN) / WINDOW_STEP) * WINDOW_STEP),
  );
}

export function rebaseRecordWindow(
  start: number,
  count: number,
  total: number,
  first: number,
  last: number,
) {
  if (start > 0 && first < WINDOW_MARGIN) return Math.max(0, start - WINDOW_STEP);
  if (start + count < total && last > count - WINDOW_MARGIN) return start + WINDOW_STEP;
  return start;
}
