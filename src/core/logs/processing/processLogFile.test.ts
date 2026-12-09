import { describe, expect, it } from 'vitest';

import { processLogFile } from './processLogFile';

import type { LogProcessingProgress } from './types';

/* ==========================================================
   LOGLENS — PROCESSING ENGINE TESTS
========================================================== */

const ERROR_LINE = '2026/11/13 08:15:32 [error] 1234#0: *15 connect() failed';

const WARN_LINE = '2026/11/13 08:16:01 [warn] 1234#0: *16 response buffered';

const CRIT_LINE = '2026/11/13 08:16:45 [crit] 1234#0: *17 permission denied';

/* ==========================================================
   TEST SUITE
========================================================== */

describe('processLogFile', () => {
  it('detects and processes Nginx logs', async () => {
    const content = [ERROR_LINE, WARN_LINE, CRIT_LINE].join('\n');

    const file = new Blob([content]);

    const result = await processLogFile(file);

    expect(result.format).toBe('nginx-error');

    expect(result.detection.format).toBe('nginx-error');

    expect(result.entries).toHaveLength(3);

    expect(result.parsedLines).toBe(3);

    expect(result.invalidLines).toBe(0);

    expect(result.levelCounts).toEqual({
      error: 1,
      warn: 1,
      crit: 1,
    });
  });

  it('builds exact, bounded severity timelines and previews beyond the retained entries', async () => {
    const filler = Array(10_001).fill(ERROR_LINE);
    const later = '2026/11/13 08:19:45 [crit] 1234#0: *18 later critical';
    const latest = '2026/11/14 09:00:00 [emerg] 1234#0: *19 latest emergency';
    const older = '2026/11/01 04:00:00 [crit] 1234#0: *20 earlier critical';
    const alert = '2026/11/14 09:00:00 [alert] 1234#0: *21 latest alert';
    const result = await processLogFile(new Blob([[...filler, later, latest, older, alert].join('\n')]));
    expect(result.entries).toHaveLength(10_000);
    const severity = result.nginxSeverity!;
    expect(severity.firstTime).toBe(Date.UTC(2026, 10, 1, 4));
    expect(severity.lastTime).toBe(Date.UTC(2026, 10, 14, 9));
    const crit = severity.levels.crit!;
    expect(crit.firstTime).toBe(Date.UTC(2026, 10, 1, 4));
    expect(crit.lastTime).toBe(Date.UTC(2026, 10, 13, 8, 19, 45));
    expect(crit.counts.length).toBeLessThanOrEqual(64);
    expect(crit.counts.filter(Boolean)).toEqual([1, 1]);
    for (const [level, count] of Object.entries(result.levelCounts)) {
      expect(severity.levels[level]?.counts.reduce((sum, value) => sum + value, 0)).toBe(count);
    }
    expect(severity.latestCritical.map(({ level, line }) => [level, line])).toEqual([
      ['alert', 10_005], ['emerg', 10_003],
    ]);
  });

  it('preserves empty intervals and separates severities in the same interval', async () => {
    const result = await processLogFile(new Blob([
      [ERROR_LINE, ERROR_LINE.replace('08:15:32', '08:15:35'),
        ERROR_LINE.replace('[error]', '[warn]')].join('\n'),
    ]));
    expect(result.nginxSeverity?.levels.error?.counts).toEqual([1, 0, 0, 1]);
    expect(result.nginxSeverity?.levels.warn?.counts).toEqual([1, 0, 0, 0]);
    expect(result.nginxSeverity?.latestCritical).toEqual([]);
  });

  it('processes the last line without a newline', async () => {
    const file = new Blob([ERROR_LINE]);

    const result = await processLogFile(file);

    expect(result.entries).toHaveLength(1);

    expect(result.entries[0].message).toBe('connect() failed');
  });

  it('handles UTF-8 and CRLF across chunk boundaries', async () => {
    const content = [`${ERROR_LINE} conexión`, WARN_LINE].join('\r\n');

    const file = new Blob([content]);

    const result = await processLogFile(file, {
      chunkSizeBytes: 1,
    });

    expect(result.entries).toHaveLength(2);

    expect(result.entries[0].message).toContain('conexión');

    expect(result.entries[1].lineNumber).toBe(2);
  });

  it('collects invalid lines', async () => {
    const content = [ERROR_LINE, 'Invalid log line', WARN_LINE].join('\n');

    const file = new Blob([content]);

    const result = await processLogFile(file);

    expect(result.parsedLines).toBe(2);

    expect(result.invalidLines).toBe(1);

    expect(result.issues).toHaveLength(1);

    expect(result.issues[0].lineNumber).toBe(2);
  });

  it('respects memory retention limits', async () => {
    const content = [ERROR_LINE, WARN_LINE, CRIT_LINE].join('\n');

    const file = new Blob([content]);

    const result = await processLogFile(file, {
      maxStoredEntries: 1,
    });

    expect(result.parsedLines).toBe(3);

    expect(result.entries).toHaveLength(1);

    expect(result.truncatedEntries).toBe(true);

    expect(result.levelCounts.error).toBe(1);

    expect(result.levelCounts.warn).toBe(1);

    expect(result.levelCounts.crit).toBe(1);
  });

  it('rejects unsupported formats', async () => {
    const file = new Blob(['This is not a supported log format']);

    await expect(processLogFile(file)).rejects.toThrow('LogLens no reconoce el formato');
  });

  it('rejects an empty file', async () => {
    const file = new Blob([]);

    await expect(processLogFile(file)).rejects.toThrow('LogLens no reconoce el formato');
  });

  it('supports cancellation before processing', async () => {
    const controller = new AbortController();

    controller.abort();

    const file = new Blob([ERROR_LINE]);

    await expect(
      processLogFile(file, {
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('supports cancellation during processing', async () => {
    const controller = new AbortController();

    const file = new Blob([Array(100).fill(ERROR_LINE).join('\n')]);

    await expect(
      processLogFile(file, {
        signal: controller.signal,

        chunkSizeBytes: 64,

        onProgress(progress) {
          if (progress.stage === 'parsing' && progress.bytesRead > 0) {
            controller.abort();
          }
        },
      }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('reports real processing progress', async () => {
    const file = new Blob([ERROR_LINE, '\n', WARN_LINE]);

    const progressEvents: LogProcessingProgress[] = [];

    const result = await processLogFile(file, {
      chunkSizeBytes: 16,

      onProgress(progress) {
        progressEvents.push(progress);
      },
    });

    expect(result.parsedLines).toBe(2);

    expect(progressEvents[0].stage).toBe('detecting');

    const lastProgress = progressEvents.at(-1);

    expect(lastProgress?.stage).toBe('completed');

    expect(lastProgress?.percent).toBe(100);

    expect(lastProgress?.bytesRead).toBe(file.size);
  });
});
