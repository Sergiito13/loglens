import type { LogEntry } from '../parsers/types';

export const MAX_COMPOSE_CONTAINERS = 500;
export const MAX_COMPOSE_CONTAINER_CHARS = 256;

interface ComposeContainerSummary {
  container: string;
  lines: number;
  firstTimestamp: string;
  lastTimestamp: string;
}

export interface DockerComposeSummary {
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

export class DockerComposeAggregator {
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
      firstTimestamp: this.firstTimestamp,
      lastTimestamp: this.lastTimestamp,
      containers: Array.from(this.containers.values(), (row) => ({ ...row }))
        .sort((a, b) => b.lines - a.lines || (a.container < b.container ? -1 : 1)),
      omittedContainerLines: this.omittedContainerLines,
    };
  }
}
