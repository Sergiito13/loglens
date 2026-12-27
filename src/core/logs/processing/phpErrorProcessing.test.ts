import { describe, expect, it } from 'vitest';
import { acceptsLogFilename } from './logFileExtensions';
import { processLogFile } from './processLogFile';
import { phpErrorRows } from '../parsers/fixtures/phpErrorFixture';

describe('native PHP diagnostic processing', () => {
  it('counts event and physical lines separately, aggregates across stream chunks', async () => {
    const file = new File([phpErrorRows.join('\r\n'), '\r\nbad'], 'php-error.log');
    const events: number[] = [];
    const result = await processLogFile(file, { maxStoredEntries: 1, chunkSizeBytes: 11 },
      line => events.push(line));
    expect(result).toMatchObject({
      format: 'php-error', totalNonEmptyLines: 9, parsedLines: 8, invalidLines: 1, truncatedEntries: true,
      levelCounts: { Warning: 1, 'Fatal error': 1, Deprecated: 1, Notice: 1 },
      phpError: { events: 4, errors: 1, warnings: 1, deprecated: 1, eventsWithTrace: 1, unresolvedTimezones: 2 },
      reportAnalysis: { errorCount: 1, mainError: { line: 2, level: 'Fatal error' }, hasZonelessDates: true },
      temporal: { totalDated: 2 },
    });
    expect(events).toEqual([1, 2, 7, 8]);
    expect(result.entries).toHaveLength(1);
    expect(result.phpError?.files[0]).toMatchObject({ name: '/srv/demo/app.php', errors: 1 });
    expect(result.phpError?.exceptions).toEqual([{ name: 'TypeError', count: 1, errors: 1, firstLine: 2 }]);
  });
  it('accepts specific PHP log rotations without accepting arbitrary rotations, and rejects PHP files', async () => {
    expect(acceptsLogFilename('php_error_log.1')).toBe(true);
    expect(acceptsLogFilename('php-error.log.4')).toBe(true);
    expect(acceptsLogFilename('random.log.2')).toBe(false);
    await expect(processLogFile(new File([phpErrorRows[0]], 'php-errors.php'))).rejects.toThrow('Joomla');
  });
  it('counts 50,000 synthetic events and preserves final original line beyond bounded preview', async () => {
    const file = new File([(phpErrorRows[0] + '\n').repeat(49_999), phpErrorRows.slice(1,6).join('\n')], 'php-error.log');
    const result = await processLogFile(file);
    expect(result.phpError).toMatchObject({ events: 50_000, errors: 1, warnings: 49_999, eventsWithTrace: 1 });
    expect(result.entries).toHaveLength(25);
    expect(result.parsedLines).toBe(50_004);
    expect(result.invalidLines).toBe(0);
    expect(result.reportAnalysis?.mainError?.line).toBe(50_000);
    expect(result.phpError?.latestErrors[0]?.line).toBe(50_000);
  });
});
