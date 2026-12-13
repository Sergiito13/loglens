import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../src/core/logs/processing/processLogFile';

const folder = process.env.LOGLENS_SPRING_FIXTURES;
const fixtures = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).logs : [];

function assertSummary(result, fixture) {
  expect(result).toMatchObject({
    format: 'spring-boot', parsedLines: fixture.lines,
    totalNonEmptyLines: fixture.lines, invalidLines: 0, levelCounts: fixture.levels,
    springBoot: { events: fixture.events, eventsWithTrace: fixture.traces },
  });
  expect(result.entries.length).toBeLessThanOrEqual(30);
  const buckets = result.springBoot.dashboard.trends.flatMap((trend) => trend.buckets);
  expect(buckets.reduce((sum, bucket) => sum + bucket.errors, 0)).toBe(fixture.levels.ERROR);
  expect(buckets.reduce((sum, bucket) => sum + bucket.warnings, 0)).toBe(fixture.levels.WARN);
}

describe.skipIf(!folder)('Spring Boot disk-fixture validation', () => {
  it('detects all three fixtures and opens the last error and its Java cause via the workers', async () => {
    expect(fixtures.map((item) => item.events)).toEqual([180, 12_000, 1_000_000]);
    for (const fixture of fixtures.slice(0, -1)) {
      const file = await openAsBlob(join(folder, fixture.name));
      expect(file.size).toBe(fixture.bytes);
      assertSummary(await processLogFile(file, { maxStoredEntries: 30 }), fixture);
    }

    const fixture = fixtures.at(-1);
    const file = await openAsBlob(join(folder, fixture.name));
    expect(file.size).toBe(fixture.bytes);
    let response;
    const processing = { postMessage() {} };
    vi.stubGlobal('self', processing);
    try {
      await import('../src/workers/logProcessing.worker');
      const startedAt = performance.now();
      const completed = await new Promise((resolve) => {
        processing.postMessage = (message) => { if (message.type !== 'progress') resolve(message); };
        processing.onmessage({ data: { type: 'start', file, options: { maxStoredEntries: 30 } } });
      });
      expect(completed.type).toBe('completed');
      assertSummary(completed.result, fixture);
      const importSeconds = (performance.now() - startedAt) / 1000;

      const editor = { postMessage(message) { if (message.type !== 'progress') response = message; } };
      vi.stubGlobal('self', editor);
      await import('../src/workers/logEditor.worker');
      await editor.onmessage({ data: { type: 'open', file, formatId: 'spring-boot', problem: null } });
      expect(response).toMatchObject({ type: 'ready', lineCount: fixture.lines });
      await editor.onmessage({ data: {
        type: 'page', id: 1, offset: 0, focusLine: fixture.anchor,
        query: { mode: 'all', text: fixture.marker, filters: { level: 'ERROR' } },
      } });
      expect(response).toMatchObject({
        type: 'page',
        page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: fixture.anchor }),
        }]) },
      });
      await editor.onmessage({ data: { type: 'trace', id: 2, line: fixture.anchor } });
      expect(response).toMatchObject({
        type: 'trace', id: 2, line: fixture.anchor,
        trace: {
          firstLine: fixture.anchor + 1, lastLine: fixture.lines,
          truncated: false, text: expect.stringContaining(fixture.marker),
        },
      });
      console.info(fixture.name, fixture.lines, 'lines; import:', importSeconds.toFixed(2), 's; EOF error:', fixture.anchor);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 180_000);
});
