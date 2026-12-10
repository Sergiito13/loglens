import { NGINX_PROBLEM_PATTERNS, type NginxProblemId } from '../analysis/nginxProblemPatterns';
import { parseNginxErrorLine } from '../parsers/nginxError.parser';
import { scanLines } from './scanLines';
import { createErrorPeakRange, type TableTimeRange } from './tableTimeRange';

export interface PeakWindow {
  start: number;
  end: number;
}

export interface PeakChange {
  id: NginxProblemId;
  label: string;
  previous: number;
  current: number;
}

export interface PeakComparison {
  previous: TableTimeRange;
  current: TableTimeRange;
  changes: PeakChange[];
  covered: boolean;
}

export function peakComparisonRanges({ start, end }: PeakWindow) {
  // Timeline endpoints are inclusive at the log's one-second precision.
  const previousEnd = start - 1000;
  return {
    previous: createErrorPeakRange(previousEnd - (end - start), previousEnd),
    current: createErrorPeakRange(start, end),
  };
}

export async function compareNginxPeak(file: Blob, window: PeakWindow, signal?: AbortSignal): Promise<PeakComparison> {
  const ranges = peakComparisonRanges(window);
  const changes = NGINX_PROBLEM_PATTERNS.map(({ id, label }) => ({ id, label, previous: 0, current: 0 }));
  let coversStart = false;
  let coversEnd = false;

  await scanLines(file, (raw, line) => {
    const entry = parseNginxErrorLine(raw, line);
    const time = entry?.timestamp;
    if (!time) return;
    if (time <= ranges.previous.from) coversStart = true;
    if (time >= ranges.current.through) coversEnd = true;
    if (time < ranges.previous.from || time > ranges.current.through || entry.level !== 'error') return;
    const pattern = NGINX_PROBLEM_PATTERNS.findIndex(({ test }) => test.test(entry.message));
    if (pattern >= 0) changes[pattern][time < ranges.current.from ? 'previous' : 'current']++;
  }, { signal });

  const covered = coversStart && coversEnd;
  return {
    ...ranges,
    covered,
    changes: covered
      ? changes.filter(row => row.current > row.previous)
          .sort((a, b) => (b.current - b.previous) - (a.current - a.previous))
          .slice(0, 3)
      : [],
  };
}
