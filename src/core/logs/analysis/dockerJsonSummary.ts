import { LogTimeAggregator } from '../aggregation/LogTimeAggregator';
import type { LogEntry } from '../parsers/types';
import type { LogTimeSeries } from '../processing/types';

function streamSeries(series: LogTimeSeries) {
  return { stepMs: series.stepMs, buckets: series.buckets.map(({ time, counts }) => ({ time, stdout: counts.other, stderr: counts.warn })) };
}
export type DockerStreamSeries = ReturnType<typeof streamSeries>;
export interface DockerJsonSummary {
  records: number; stdout: number; stderr: number; multiline: number; unterminated: number;
  temporal: { all: DockerStreamSeries; lastHour: DockerStreamSeries; lastSixHours: DockerStreamSeries; lastDay: DockerStreamSeries };
  recent: Array<{ line: number; stream: string; timestamp: string; message: string }>;
}
export class DockerJsonAggregator {
  private stdout = 0;
  private stderr = 0;
  private multiline = 0;
  private unterminated = 0;
  private time = new LogTimeAggregator();
  private recent: DockerJsonSummary['recent'] = [];
  add(entry: LogEntry) {
    if (entry.level === 'stdout') this.stdout++; else this.stderr++;
    if (entry.metadata.multiline) this.multiline++;
    if (!entry.metadata.terminated) this.unterminated++;
    // Use bounded time bucket storage only, expose stream counts rather than severity.
    if (entry.timestamp) this.time.addTime(Date.parse(entry.timestamp), entry.level === 'stdout' ? 'other' : 'warn');
    this.recent.push({ line: entry.lineNumber, stream: entry.level, timestamp: String(entry.metadata.sourceTimestamp), message: entry.message.slice(0,512) });
    if (this.recent.length > 10) this.recent.shift();
  }
  result(): DockerJsonSummary {
    const time = this.time.result();
    return { records: this.stdout + this.stderr, stdout: this.stdout, stderr: this.stderr,
      multiline: this.multiline, unterminated: this.unterminated, recent: [...this.recent].reverse(),
      temporal: { all: streamSeries(time.all), lastHour: streamSeries(time.lastHour), lastSixHours: streamSeries(time.lastSixHours), lastDay: streamSeries(time.lastDay) } };
  }
}
