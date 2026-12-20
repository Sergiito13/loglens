import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from './processLogFile';

const info = '[2026-12-11 08:15:32] production.INFO: Petición recibida';
const error = '[2026-12-11 08:15:33] production.ERROR: No se pudo guardar';
const frame = '#0 /srv/shop/app/Service.php(22): conexión()';

describe('Laravel streaming processing', () => {
  it('counts all events by wall-clock time, independently of the preview and trace lines', async () => {
    const input = [
      error, '[stacktrace]', frame, '"}',
      '[2026-12-11 08:15:33] production.WARNING: Queue retry',
      '[2026-12-11 08:15:33] production.ALERT: Queue stalled',
      info,
    ].join('\n');
    const result = await processLogFile(new Blob([input]), { maxStoredEntries: 0, chunkSizeBytes: 11 });
    expect(result.entries).toEqual([]);
    expect(result.laravel?.events).toBe(4);
    expect(result.temporal?.all.buckets).toEqual([
      { time: Date.UTC(2026, 11, 11, 8, 15, 32), counts: { error: 0, warn: 0, critical: 0, other: 1 } },
      { time: Date.UTC(2026, 11, 11, 8, 15, 33), counts: { error: 1, warn: 1, critical: 1, other: 0 } },
    ]);
  });

  it('accepts a standard single-entry Laravel file without options', async () => {
    const result = await processLogFile(new Blob([info]));
    expect(result).toMatchObject({ format: 'laravel', levelCounts: { INFO: 1 }, laravel: { events: 1 } });
  });

  it.each([1, 23, 4096])('preserves event boundaries and UTF-8 byte offsets with %s-byte chunks', async (chunkSizeBytes) => {
    const prefix = '\uFEFF' + info + '\r\n';
    const failure = [error, '[stacktrace]', frame, '', '#1 {main}', '"}'].join('\r\n');
    const onValidLine = vi.fn();
    const progress = vi.fn();
    const file = new Blob([prefix, failure, '\r\nunrecognized\r\n', info]);
    const result = await processLogFile(file, {
      chunkSizeBytes, onProgress: progress,
    }, onValidLine);

    expect(result).toMatchObject({
      format: 'laravel', totalNonEmptyLines: 8, parsedLines: 7, invalidLines: 1,
      truncatedEntries: false, levelCounts: { INFO: 2, ERROR: 1 },
      laravel: { events: 3, eventsWithTrace: 1, eventsWithExceptionClass: 0, truncatedTraceEvents: 0 },
      entries: [
        { lineNumber: 1, raw: info },
        { lineNumber: 2, raw: error, metadata: { endLineNumber: 7, trace: '[stacktrace]\n' + frame + '\n\n#1 {main}\n"}' } },
        { lineNumber: 9, raw: info },
      ],
      issues: [{ lineNumber: 8, raw: 'unrecognized' }],
    });
    expect(onValidLine.mock.calls.slice(0, 2)).toEqual([[1, 0], [2, new Blob([prefix]).size]]);
    expect(onValidLine).toHaveBeenLastCalledWith(9, new Blob([prefix, failure, '\r\nunrecognized\r\n']).size);
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({
      stage: 'completed', bytesRead: file.size, processedLines: 8, parsedLines: 7, invalidLines: 1,
    }));
  });

  it('limits a long preview without dropping frames from the counts or the original range', async () => {
    const many = Array.from({ length: 1_200 }, () => frame);
    const input = [error, '[stacktrace]', ...many, '"}', info].join('\n');
    const result = await processLogFile(new Blob([input]), { chunkSizeBytes: 127 });
    expect(result).toMatchObject({
      parsedLines: 1_204, totalNonEmptyLines: 1_204, invalidLines: 0, truncatedEntries: false,
      laravel: { events: 2, eventsWithTrace: 1, truncatedTraceEvents: 1 },
    });
    expect(result.entries[0].metadata).toMatchObject({ endLineNumber: 1_203, traceTruncated: true });
    expect(String(result.entries[0].metadata.trace).length).toBeLessThan(32 * 1024);
    expect(result.entries[1].metadata).not.toHaveProperty('traceTruncated');
  });

  it('flushes the final open trace at EOF even when entries and issues are not retained', async () => {
    const result = await processLogFile(new Blob([info, '\nmalformed\n', error, '\r[stacktrace]\r', frame]), {
      maxStoredEntries: 0, maxStoredIssues: 0, chunkSizeBytes: 5,
    });
    expect(result).toMatchObject({
      parsedLines: 4, invalidLines: 1, totalNonEmptyLines: 5, truncatedEntries: true,
      truncatedIssues: true, entries: [], issues: [], laravel: { events: 2, eventsWithTrace: 1 },
    });
  });
});
