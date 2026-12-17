import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from '../src/core/editor/adapters/registry';
import { scanMatches } from '../src/core/editor/relatedIndex';
import { acceptsLogFilename } from '../src/core/logs/processing/logFileExtensions';
import { processLogFile } from '../src/core/logs/processing/processLogFile';

const folder = process.env.LOGLENS_APACHE_FIXTURES;
const manifest = folder ? JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) : null;

it('allows the extensionless Apache basename but not arbitrary files or archives', () => {
  expect(acceptsLogFilename('error_log')).toBe(true);
  expect(acceptsLogFilename('error_log.gz')).toBe(false);
  expect(acceptsLogFilename('other_error_log')).toBe(false);
});

describe.skipIf(!manifest)('Apache Error Log exported files', () => {
  it.each(manifest?.logs ?? [{ name: 'fixtures not generated' }])('streams and searches $name with exact counters and byte offsets', async (f) => {
    expect(manifest.synthetic).toBe(true);
    const file = await openAsBlob(join(folder, f.name));
    expect(file.size).toBe(f.bytes);
    expect(await file.slice(f.lastByte).text()).toContain(f.probe);
    const slices = vi.spyOn(file, 'slice');
    let last;
    const start = performance.now();
    const result = await processLogFile(file, {}, (line, byte) => { last = { line, byte }; });
    expect(result).toMatchObject({
      format: 'apache-error', totalNonEmptyLines: f.physicalLines, parsedLines: f.events, invalidLines: f.invalidLines,
      apacheErrorDashboard: { failures: f.failures, warnings: f.warnings, recent: expect.arrayContaining([
        expect.objectContaining({ line: f.lastLine, code: 'AH01071' }),
      ]) },
    });
    expect(result.entries).toHaveLength(25);
    expect(last).toEqual({ line: f.lastLine, byte: f.lastByte });
    expect(slices.mock.calls.every(([from, to]) => (to ?? file.size) - (from ?? 0) <= 256 * 1024)).toBe(true);
    const imported = performance.now();
    expect(await scanMatches(file, { problem: null, text: f.probe, filters: { severity: 'failure', apacheCode: 'AH01071' } },
      getEditorAdapter('apache-error'))).toEqual([f.lastLine]);
    console.info(f.name, f.bytes, 'bytes;', f.events, 'events;', 'import', ((imported - start) / 1000).toFixed(2),
      's; search', ((performance.now() - imported) / 1000).toFixed(2), 's; final event at line', f.lastLine);
  }, 180_000);
});
