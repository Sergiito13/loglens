import type { LogTimeSeries } from '../../../../core/logs/processing/types';

export interface JoomlaIncidentBucket { start: number; end: number; errors: number; warnings: number }

/** Coalesce at most 64 contiguous UTC buckets, retaining empty periods and exact half-open intervals. */
export function buildJoomlaIncidentBuckets(series?: LogTimeSeries): JoomlaIncidentBucket[] {
  const buckets = series?.buckets ?? [];
  if (!series || !buckets.length || series.stepMs <= 0) return [];
  const start = buckets[0].time;
  const span = buckets.at(-1)!.time - start + series.stepMs;
  const width = Math.max(series.stepMs, Math.ceil(span / series.stepMs / 64) * series.stepMs);
  const graph = Array.from({ length: Math.ceil(span / width) }, (_, index) =>
    ({ start: start + index * width, end: start + (index + 1) * width, errors: 0, warnings: 0 }));
  for (const bucket of buckets) {
    const row = graph[Math.floor((bucket.time - start) / width)];
    row.errors += bucket.counts.error + bucket.counts.critical;
    row.warnings += bucket.counts.warn;
  }
  return graph;
}
