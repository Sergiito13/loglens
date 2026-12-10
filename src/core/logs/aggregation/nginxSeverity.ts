import type { LogEntry } from '../parsers/types';

import { NginxBackendAggregator, type NginxBackendRanking } from '../analysis/nginxBackends';

const MAX_BUCKETS = 64;
const CRITICAL_LEVELS = new Set(['crit', 'alert', 'emerg']);

type TimeWindow = { firstTime: number; lastTime: number };

export type NginxSeverityDetails = TimeWindow & { counts: number[]; backends: NginxBackendRanking };

type CriticalPreview = {
  time: number;
  line: number;
  level: string;
  message: string;
};

export interface NginxSeverityAnalysis extends TimeWindow {
  levels: Partial<Record<string, NginxSeverityDetails>>;
  latestCritical: CriticalPreview[];
}

type LevelState = TimeWindow & { buckets: Map<number, number>; backends: NginxBackendAggregator };

const bucketStart = (time: number, step: number) => Math.floor(time / step) * step;

function addCount(buckets: Map<number, number>, key: number, count: number) {
  buckets.set(key, (buckets.get(key) ?? 0) + count);
}

/** Exact per-level counts in at most 64 common intervals across the whole file. */
export class NginxSeverityAggregator {
  private firstTime = Infinity;
  private lastTime = -Infinity;
  private stepMs = 1000;
  private readonly levels = new Map<string, LevelState>();
  private readonly previews: CriticalPreview[] = [];

  add(entry: LogEntry) {
    if (!entry.timestamp) return;
    // Nginx timestamps are timezone-free; use UTC only as a numeric file clock.
    const time = Date.parse(`${entry.timestamp}Z`);
    if (!Number.isFinite(time)) return;

    if (time < this.firstTime || time > this.lastTime) {
      this.firstTime = Math.min(this.firstTime, time);
      this.lastTime = Math.max(this.lastTime, time);
      let step = this.stepMs;
      while (
        bucketStart(this.lastTime, step) - bucketStart(this.firstTime, step) >=
        MAX_BUCKETS * step
      ) {
        step *= 2;
      }
      if (step !== this.stepMs) {
        for (const state of this.levels.values()) {
          const merged = new Map<number, number>();
          for (const [key, count] of state.buckets) addCount(merged, bucketStart(key, step), count);
          state.buckets = merged;
        }
        this.stepMs = step;
      }
    }

    let state = this.levels.get(entry.level);
    if (!state) {
      state = { firstTime: time, lastTime: time, buckets: new Map(), backends: new NginxBackendAggregator() };
      this.levels.set(entry.level, state);
    } else {
      state.firstTime = Math.min(state.firstTime, time);
      state.lastTime = Math.max(state.lastTime, time);
    }
    state.backends.add(entry);
    addCount(state.buckets, bucketStart(time, this.stepMs), 1);

    if (CRITICAL_LEVELS.has(entry.level)) {
      const index = this.previews.findIndex(
        (old) => old.time < time || (old.time === time && old.line < entry.lineNumber),
      );
      if (index >= 0 || this.previews.length < 2) {
        const message =
          entry.message.length > 240 ? `${entry.message.slice(0, 239)}…` : entry.message;
        this.previews.splice(index < 0 ? this.previews.length : index, 0, {
          time,
          line: entry.lineNumber,
          level: entry.level,
          message,
        });
        this.previews.length = Math.min(this.previews.length, 2);
      }
    }
  }

  result(): NginxSeverityAnalysis | undefined {
    if (!this.levels.size) return undefined;
    const start = bucketStart(this.firstTime, this.stepMs);
    const length = (bucketStart(this.lastTime, this.stepMs) - start) / this.stepMs + 1;
    const levels = Object.fromEntries(
      [...this.levels].map(([level, state]) => {
        const counts: number[] = Array.from({ length }, () => 0);
        for (const [key, count] of state.buckets) counts[(key - start) / this.stepMs] = count;
        return [level, { firstTime: state.firstTime, lastTime: state.lastTime, counts, backends: state.backends.result() }];
      }),
    );
    return {
      firstTime: this.firstTime,
      lastTime: this.lastTime,
      levels,
      latestCritical: [...this.previews],
    };
  }
}

export function isNginxCriticalLevel(level: string) {
  return CRITICAL_LEVELS.has(level);
}
