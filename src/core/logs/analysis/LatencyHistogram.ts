const BOUNDS = [0, .1, .5, 1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750,
  1000, 1500, 2000, 3000, 5000, 10_000, 30_000, 60_000, 120_000, 300_000, 600_000, 3_600_000];

export class LatencyHistogram {
  private readonly counts = new Uint32Array(BOUNDS.length + 1);
  samples = 0;
  max = 0;

  add(ms: number) {
    const index = BOUNDS.findIndex(bound => ms <= bound);
    this.counts[index < 0 ? BOUNDS.length : index]++;
    this.samples++;
    this.max = Math.max(this.max, ms);
  }

  p95() {
    if (!this.samples) return null;
    let rank = Math.ceil(this.samples * .95);
    for (let i = 0; i < this.counts.length; i++) {
      rank -= this.counts[i];
      if (rank <= 0) return Math.min(BOUNDS[i] ?? this.max, this.max);
    }
    return null;
  }
}

