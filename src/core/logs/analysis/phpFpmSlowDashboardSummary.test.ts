import { describe, expect, it } from 'vitest';
import { PhpFpmSlowDashboardAggregator } from './phpFpmSlowDashboardSummary';
import type { LogEntry } from '../parsers/types';

function trace(line: number, stamp: number, script = '/index.php'): LogEntry {
  return { format: 'php-fpm-slow', lineNumber: line, timestamp: null, level: 'slow', message: '', raw: '',
    metadata: { pool: 'app', script, topFunction: 'query', topFile: '/db.php', wallTimeMs: stamp } };
}

describe('PHP-FPM slowlog dashboard aggregation', () => {
  it('coarsens long spans and counts exact totals, including out-of-order local times', () => {
    const a = new PhpFpmSlowDashboardAggregator();
    const hour = 3600000;
    for (const [i, t] of [5, 720, 1, 200].entries()) a.add(trace(i + 1, t * hour));
    const r = a.result();
    expect(r.timeline.stepMs).toBeGreaterThan(hour);
    expect(r.timeline.buckets.length).toBeLessThanOrEqual(120);
    expect(r.timeline.buckets.reduce((acc, b) => acc + b.count, 0)).toBe(4);
    expect(r.timeline.buckets.some(b => b.count === 0)).toBe(true);
    expect(r.recent.map(e => e.line)).toEqual([4, 3, 2, 1]);
    expect(r.functions.groups[0]).toEqual({ name: 'query', count: 4 });
  });
  it('limits cardinality and reports the omitted events without merging long names', () => {
    const a = new PhpFpmSlowDashboardAggregator();
    for (let i = 1; i <= 520; i++) a.add(trace(i, 0, '/file' + i));
    a.add(trace(521, 0, 'x'.repeat(513)));
    a.add(trace(522, 0, '/file1'));
    const r = a.result();
    expect(r.scripts).toMatchObject({ omitted: 9, groups: [{ name: '/file1', count: 2 }, ...r.scripts.groups.slice(1)] });
    expect(r.scripts.groups).toHaveLength(10);
    expect(r.pools.groups[0].count).toBe(522);
    expect(r.recent).toHaveLength(10);
  });
});
