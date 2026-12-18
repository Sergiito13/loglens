import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from '../src/core/editor/adapters/registry';
import { scanMatches } from '../src/core/editor/relatedIndex';
import { buildLineIndex } from '../src/core/editor/lineIndex';
import { readLogTrace } from '../src/core/editor/laravelTrace';
import { acceptsLogFilename } from '../src/core/logs/processing/logFileExtensions';
import { processLogFile } from '../src/core/logs/processing/processLogFile';

const folder = process.env.LOGLENS_PHP_FPM_FIXTURES;
const manifest = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) : null;

it('accepts native slowlog filenames and rejects wrong content with a reserved suffix', async () => {
  expect(acceptsLogFilename('php-fpm.log.slow')).toBe(true);
  expect(acceptsLogFilename('php-fpm.slowlog')).toBe(true);
  expect(acceptsLogFilename('php-fpm.slowlog.gz')).toBe(false);
  const access = new File(['127.0.0.1 - - [18/Dec/2026:15:15:16 +0000] "GET / HTTP/1.1" 200 4\n'], 'wrong.slow');
  await expect(processLogFile(access)).rejects.toThrow('PHP-FPM');
});

describe.skipIf(!manifest)('PHP-FPM native generated files', () => {
  it.each(manifest?.logs ?? [{ name: 'fixtures not generated' }])('streams, searches and inspects $name', async (f) => {
    expect(manifest.synthetic).toBe(true);
    const file = await openAsBlob(join(folder, f.name));
    expect(file.size).toBe(f.bytes);
    const slices = vi.spyOn(file, 'slice');
    let last;
    const start = performance.now();
    const result = await processLogFile(file, {}, (line, byte) => { last = { line, byte }; });
    expect(result).toMatchObject({
      format: 'php-fpm-slow', totalNonEmptyLines: f.nonEmptyLines, parsedLines: f.events * 3, invalidLines: f.invalidLines,
      phpFpmSlow: { events: f.events, frames: f.frames, dumpFailures: f.dumpFailures },
      phpFpmSlowDashboard: { recent: expect.arrayContaining([expect.objectContaining({ line: f.lastLine })]) },
    });
    expect(result.entries).toHaveLength(25);
    expect(last).toEqual({ line: f.lastLine, byte: f.lastByte });
    expect(slices.mock.calls.every(([from, to]) => (to ?? file.size) - (from ?? 0) <= 256 * 1024)).toBe(true);
    const imported = performance.now();
    expect(await scanMatches(file, { problem: null, text: f.probe, filters: {} }, getEditorAdapter('php-fpm-slow')))
      .toEqual([f.lastLine]);
    const searched = performance.now();
    const index = await buildLineIndex(file);
    expect(index.lineCount).toBe(f.lines);
    const trace = await readLogTrace(file, index, f.lastLine, 'php-fpm-slow');
    expect(trace).toMatchObject({ firstLine: f.lastLine, lastLine: f.lines, truncated: false });
    expect(trace?.text).toContain(f.probe);
    console.info(f.name, f.bytes, 'bytes;', f.events, 'events;', 'import', ((imported - start) / 1000).toFixed(2),
      's; search', ((searched - imported) / 1000).toFixed(2), 's; final event at line', f.lastLine);
  }, 180_000);
});
