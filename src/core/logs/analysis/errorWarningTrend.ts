const MAX_BUCKETS = 64;
type Bucket = { errors: number; warnings: number };
export type ErrorWarningSeries<Clock extends string> = {
  clock: Clock;
  stepMs: number;
  buckets: Array<Bucket & { time: number }>;
};

export class ErrorWarningTrend {
  private stepMs = 1000;
  private first = Infinity;
  private last = -Infinity;
  private buckets = new Map<number, Bucket>();

  private bucket(time: number) {
    return Math.floor(time / this.stepMs) * this.stepMs;
  }

  private addCounts(buckets: Map<number, Bucket>, time: number, errors: number, warnings: number) {
    const key = this.bucket(time);
    const current = buckets.get(key);
    if (current) {
      current.errors += errors;
      current.warnings += warnings;
    } else {
      buckets.set(key, { errors, warnings });
    }
  }

  add(time: number, level: 'ERROR' | 'WARN') {
    this.first = Math.min(this.first, time);
    this.last = Math.max(this.last, time);
    const previousStep = this.stepMs;
    while ((this.bucket(this.last) - this.bucket(this.first)) / this.stepMs >= MAX_BUCKETS) this.stepMs *= 2;
    if (this.stepMs !== previousStep) {
      const rebinned = new Map<number, Bucket>();
      for (const [time, { errors, warnings }] of this.buckets) {
        this.addCounts(rebinned, time, errors, warnings);
      }
      this.buckets = rebinned;
    }
    this.addCounts(this.buckets, time, level === 'ERROR' ? 1 : 0, level === 'WARN' ? 1 : 0);
  }

  result<Clock extends string>(clock: Clock): ErrorWarningSeries<Clock> | null {
    if (!this.buckets.size) return null;
    const start = this.bucket(this.first);
    const end = this.bucket(this.last);
    const buckets = Array.from({ length: (end - start) / this.stepMs + 1 }, (_, index) => {
      const time = start + index * this.stepMs;
      return { time, ...(this.buckets.get(time) ?? { errors: 0, warnings: 0 }) };
    });
    return { clock, stepMs: this.stepMs, buckets };
  }
}
