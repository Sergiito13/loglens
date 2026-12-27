import { LogTimeAggregator } from '../aggregation/LogTimeAggregator';
import type { LogEntry } from '../parsers/types';
import type { LogTimeSeries } from '../processing/types';

function streamSeries(series: LogTimeSeries) {
  return { stepMs: series.stepMs, buckets: series.buckets.map(({ time, counts }) => ({ time, stdout: counts.other, stderr: counts.warn })) };
}
export type DockerStreamSeries = ReturnType<typeof streamSeries>;
export type DockerStream = 'stdout' | 'stderr';
type Shapes = Record<DockerStream, { multiline: number; unterminated: number }>;

export function dockerChartSeries(series: DockerStreamSeries): DockerStreamSeries {
  if (!series.buckets.length) return series;
  const first = series.buckets[0].time;
  const last = series.buckets.at(-1)!.time;
  // Preserve every original bucket; include gaps explicitly and keep rendering bounded.
  const multiplier = Math.max(1, Math.ceil((last - first + series.stepMs) / (64 * series.stepMs)));
  const stepMs = multiplier * series.stepMs;
  const count = Math.floor((last - first) / stepMs) + 1;
  const buckets = Array.from({ length: count }, (_, i) => ({ time: first + i * stepMs, stdout: 0, stderr: 0 }));
  for (const bucket of series.buckets) {
    const target = buckets[Math.floor((bucket.time - first) / stepMs)];
    target.stdout += bucket.stdout;
    target.stderr += bucket.stderr;
  }
  return { stepMs, buckets };
}

export const dockerWindowKey = (start: number, end: number) => JSON.stringify([start, end]);
export function parseDockerWindow(value: string): [number, number] | null {
  if (value.length > 64) return null;
  try {
    const range: unknown = JSON.parse(value);
    return Array.isArray(range) && range.length === 2 && range.every(Number.isSafeInteger) && range[0] < range[1]
      && JSON.stringify(range) === value ? [range[0], range[1]] : null;
  } catch { return null; }
}
export interface DockerJsonSummary {
  records: number; stdout: number; stderr: number; multiline: number; unterminated: number;
  temporal: { all: DockerStreamSeries; lastHour: DockerStreamSeries; lastSixHours: DockerStreamSeries; lastDay: DockerStreamSeries };
  shapes: Shapes;
  recent: Array<{ line: number; stream: string; timestamp: string; message: string }>;
  recentStderr: DockerJsonSummary['recent'];
}
export class DockerJsonAggregator {
  private stdout = 0;
  private stderr = 0;
  private multiline = 0;
  private unterminated = 0;
  private time = new LogTimeAggregator();
  private recent: DockerJsonSummary['recent'] = [];
  private recentStderr: DockerJsonSummary['recent'] = [];
  private shapes: Shapes = { stdout: { multiline: 0, unterminated: 0 }, stderr: { multiline: 0, unterminated: 0 } };
  add(entry: LogEntry) {
    const stream = entry.level === 'stdout' ? 'stdout' : 'stderr';
    if (stream === 'stdout') this.stdout++; else this.stderr++;
    if (entry.metadata.multiline) this.shapes[stream].multiline++;
    if (!entry.metadata.terminated) this.shapes[stream].unterminated++;
    if (entry.metadata.multiline) this.multiline++;
    if (!entry.metadata.terminated) this.unterminated++;
    // Use bounded time bucket storage only, expose stream counts rather than severity.
    if (entry.timestamp) this.time.addTime(Date.parse(entry.timestamp), entry.level === 'stdout' ? 'other' : 'warn');
    this.recent.push({ line: entry.lineNumber, stream: entry.level, timestamp: String(entry.metadata.sourceTimestamp), message: entry.message.slice(0,512) });
    if (this.recent.length > 10) this.recent.shift();
    if (stream === 'stderr') {
      this.recentStderr.push(this.recent.at(-1)!);
      if (this.recentStderr.length > 6) this.recentStderr.shift();
    }
  }
  result(): DockerJsonSummary {
    const time = this.time.result();
    return { records: this.stdout + this.stderr, stdout: this.stdout, stderr: this.stderr,
      multiline: this.multiline, unterminated: this.unterminated, recent: [...this.recent].reverse(),
      shapes: { stdout: { ...this.shapes.stdout }, stderr: { ...this.shapes.stderr } }, recentStderr: [...this.recentStderr].reverse(),
      temporal: { all: streamSeries(time.all), lastHour: streamSeries(time.lastHour), lastSixHours: streamSeries(time.lastSixHours), lastDay: streamSeries(time.lastDay) } };
  }
}
