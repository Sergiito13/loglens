import type { LogEntry } from '../parsers/types';

export const MAX_COMPOSE_CONTAINERS = 500;
export const MAX_COMPOSE_CONTAINER_CHARS = 256;

interface ComposeContainerSummary {
  container: string;
  lines: number;
  firstTimestamp: string;
  lastTimestamp: string;
}

export interface ComposeActivity {
  stepMs: number;
  buckets: { time: number; lines: number }[];
}

export interface ComposeRecentLine {
  line: number;
  container: string;
  time: string;
  message: string;
}

export interface DockerComposeSummary {
  activity: ComposeActivity | null;
  recent: ComposeRecentLine[];
  lines: number;
  firstTimestamp: string | null;
  lastTimestamp: string | null;
  containers: ComposeContainerSummary[];
  /** Valid lines not assigned to a retained container; counts above remain exact. */
  omittedContainerLines: number;
}

/** Compose parser timestamps are UTC; fixed precision makes comparisons exact. */
function sortableTimestamp(timestamp: string): string {
  return timestamp.slice(0, 19) + '.' + timestamp.slice(20, -1).padEnd(9, '0') + 'Z';
}

/** Adaptive UTC volume bins; bounded regardless of log duration and ordering. */
class ComposeVolume {
  private stepMs = 1000;
  private first = Infinity;
  private last = -Infinity;
  private counts = new Map<number, number>();

  add(time: number) {
    if (!Number.isFinite(time)) return;
    this.first = Math.min(this.first,time);
    this.last = Math.max(this.last,time);
    const previous = this.stepMs;
    const bucket = (t: number) => Math.floor(t/this.stepMs)*this.stepMs;
    while ((bucket(this.last)-bucket(this.first))/this.stepMs >= 64) this.stepMs *= 2;
    if (previous !== this.stepMs) {
      const rebinned = new Map<number,number>();
      for (const [t,n] of this.counts) {
        const key=bucket(t);
        rebinned.set(key,(rebinned.get(key)??0)+n);
      }
      this.counts=rebinned;
    }
    const key=bucket(time);
    this.counts.set(key,(this.counts.get(key)??0)+1);
  }

  result(): ComposeActivity | null {
    if (!this.counts.size) return null;
    const start=Math.floor(this.first/this.stepMs)*this.stepMs;
    const end=Math.floor(this.last/this.stepMs)*this.stepMs;
    return {stepMs:this.stepMs,buckets:Array.from({length:(end-start)/this.stepMs+1},(_,i)=>{
      const time=start+i*this.stepMs;
      return {time,lines:this.counts.get(time)??0};
    })};
  }
}

export class DockerComposeAggregator {
  private readonly volume = new ComposeVolume();
  private readonly recent: ComposeRecentLine[] = [];
  private readonly containers = new Map<string, ComposeContainerSummary>();
  private lines = 0;
  private firstTimestamp: string | null = null;
  private lastTimestamp: string | null = null;
  private omittedContainerLines = 0;

  add(entry: LogEntry): void {
    const { container } = entry.metadata;
    if (typeof container !== 'string' || entry.timestamp === null) return;

    const time = sortableTimestamp(entry.timestamp);
    this.lines++;
    this.volume.add(Date.parse(time));
    this.recent.push({line:entry.lineNumber,container:container.slice(0,256),time,message:entry.message.slice(0,240)});
    if(this.recent.length>10)this.recent.shift();
    if (this.firstTimestamp === null || time < this.firstTimestamp) this.firstTimestamp = time;
    if (this.lastTimestamp === null || time > this.lastTimestamp) this.lastTimestamp = time;

    const row = this.containers.get(container);
    if (row) {
      row.lines++;
      if (time < row.firstTimestamp) row.firstTimestamp = time;
      if (time > row.lastTimestamp) row.lastTimestamp = time;
    } else if (container.length <= MAX_COMPOSE_CONTAINER_CHARS && this.containers.size < MAX_COMPOSE_CONTAINERS) {
      this.containers.set(container, { container, lines: 1, firstTimestamp: time, lastTimestamp: time });
    } else {
      this.omittedContainerLines++;
    }
  }

  result(): DockerComposeSummary {
    return {
      lines: this.lines,
      activity: this.volume.result(),
      recent: this.recent.slice().reverse(),
      firstTimestamp: this.firstTimestamp,
      lastTimestamp: this.lastTimestamp,
      containers: Array.from(this.containers.values(), (row) => ({ ...row }))
        .sort((a, b) => b.lines - a.lines || (a.container < b.container ? -1 : 1)),
      omittedContainerLines: this.omittedContainerLines,
    };
  }
}
