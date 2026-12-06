/** Physical line intervals matching matchDensity's floor-based bucket assignment. */
export function minimapRange(bin: number, total: number, bins: number) {
  const first = Math.ceil((bin * total) / bins) + 1;
  const last = Math.ceil(((bin + 1) * total) / bins);
  return { first, last, size: Math.max(0, last - first + 1) };
}

/** Width relative to all physical lines in the bucket, never the busiest bucket. */
export function minimapRatio(count: number, size: number): number {
  return size > 0 ? Math.min(1, Math.max(0, count / size)) : 0;
}

export function minimapPosition(line: number, total: number): number {
  return total > 0 ? Math.min(100, Math.max(0, ((line - 0.5) / total) * 100)) : 0;
}
