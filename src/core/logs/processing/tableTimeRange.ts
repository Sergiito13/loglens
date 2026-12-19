import type { LogEntry } from '../parsers/types';

export type TableTimeRange = Readonly<{
  from: string;
  through: string;
  kind?: 'error-peak';
}>;

export function createErrorPeakRange(start: number, end: number): TableTimeRange {
  const second = (time: number) => new Date(time).toISOString().slice(0, 19);
  return { kind: 'error-peak', from: second(start), through: second(end) };
}

export function isWithinErrorPeak(entry: LogEntry, { from, through }: TableTimeRange) {
  return entry.level === 'error' && entry.timestamp !== null &&
    entry.timestamp >= from && entry.timestamp <= through;
}

export function formatTableTimeRange({ from, through }: TableTimeRange) {
  if (from.slice(0, 10) === through.slice(0, 10)) return `${from.slice(11)}–${through.slice(11)}`;
  const label = (minute: string) =>
    `${minute.slice(8, 10)}/${minute.slice(5, 7)}/${minute.slice(0, 4)} ${minute.slice(11)}`;
  return `${label(from)} – ${label(through)}`;
}
