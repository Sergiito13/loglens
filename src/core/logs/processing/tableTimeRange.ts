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

function isLogMinute(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  // UTC is only used to validate calendar fields, not to infer the log's zone.
  const date = new Date(`${value}:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value;
}

export function createTableTimeRange(from: string, through: string): TableTimeRange | null {
  return isLogMinute(from) && isLogMinute(through) && from <= through ? { from, through } : null;
}

export function formatTableTimeRange({ from, through }: TableTimeRange) {
  if (from.slice(0, 10) === through.slice(0, 10)) return `${from.slice(11)}–${through.slice(11)}`;
  const label = (minute: string) =>
    `${minute.slice(8, 10)}/${minute.slice(5, 7)}/${minute.slice(0, 4)} ${minute.slice(11)}`;
  return `${label(from)} – ${label(through)}`;
}
