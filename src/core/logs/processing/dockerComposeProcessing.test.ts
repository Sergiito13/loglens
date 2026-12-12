import { describe, expect, it, vi } from 'vitest';
import { MAX_COMPOSE_CONTAINERS } from '../analysis/dockerComposeSummary';
import { processLogFile } from './processLogFile';

const date = '2026-12-12T18:32:00';
const row = (container: string, time = date + '.000000001Z', message = 'salida') =>
  container + ' | ' + time + ' ' + message;

describe('Docker Compose streaming summaries', () => {
  it.each([1, 23, 4096])('handles interleaved containers and UTF-8/CRLF with %s-byte chunks', async (chunkSizeBytes) => {
    const first = row('web-1', date + 'Z', 'Espa\u00f1a');
    const second = row('db-1', date + '.000000002Z', 'stderr does not mean error');
    const third = row('web-1', '2026-12-12T19:32:00.000000001+01:00');
    const prefix = '\uFEFF' + first + '\r\n\r\n';
    const onValidLine = vi.fn();
    const input = new Blob([prefix, second, '\r\nbad\r\n', third]);
    const result = await processLogFile(input, { chunkSizeBytes }, onValidLine);

    expect(result).toMatchObject({
      format: 'docker-compose', parsedLines: 3, invalidLines: 1, totalNonEmptyLines: 4,
      levelCounts: { UNKNOWN: 3 }, truncatedEntries: false,
      entries: [{ raw: first, lineNumber: 1 }, { raw: second, lineNumber: 3 }, { raw: third, lineNumber: 5 }],
      issues: [{ raw: 'bad', lineNumber: 4 }],
      dockerCompose: {
        lines: 3, firstTimestamp: date + '.000000000Z', lastTimestamp: date + '.000000002Z',
        omittedContainerLines: 0,
        containers: [
          { container: 'web-1', lines: 2, firstTimestamp: date + '.000000000Z', lastTimestamp: date + '.000000001Z' },
          { container: 'db-1', lines: 1, firstTimestamp: date + '.000000002Z', lastTimestamp: date + '.000000002Z' },
        ],
      },
    });
    expect(onValidLine.mock.calls).toEqual([
      [1, 0],
      [3, new Blob([prefix]).size],
      [5, new Blob([prefix, second, '\r\nbad\r\n']).size],
    ]);
    expect(result.temporal).toBeUndefined();
    expect(result.nginxSeverity).toBeUndefined();
    expect(result.laravel).toBeUndefined();
    expect(result.httpAccess).toBeUndefined();
  });

  it('keeps totals and time bounds exact without treating a capped list as a full ranking', async () => {
    const names = Array.from({ length: MAX_COMPOSE_CONTAINERS }, (_, i) => 'app-' + i);
    const input = [
      ...names.map((name) => row(name)),
      row('unlisted', '2026-12-12T18:31:00Z'),
      row('unlisted', '2026-12-12T18:33:00Z'),
      row('x'.repeat(257)),
      row(names[0]),
    ].join('\n');
    const result = await processLogFile(new Blob([input]), { maxStoredEntries: 0 });
    const summary = result.dockerCompose!;
    expect(result.entries).toEqual([]);
    expect(result.truncatedEntries).toBe(true);
    expect(summary).toMatchObject({
      lines: 504, omittedContainerLines: 3,
      firstTimestamp: '2026-12-12T18:31:00.000000000Z',
      lastTimestamp: '2026-12-12T18:33:00.000000000Z',
    });
    expect(summary.containers).toHaveLength(MAX_COMPOSE_CONTAINERS);
    expect(summary.containers[0]).toMatchObject({ container: 'app-0', lines: 2 });
    expect(summary.containers.reduce((count, item) => count + item.lines, 0) + summary.omittedContainerLines)
      .toBe(result.parsedLines);
  });

  it('omits a long name even before the cap is reached but still counts its line', async () => {
    const result = await processLogFile(new Blob([row('x'.repeat(257)), '\n', row('web-1')]));
    expect(result.dockerCompose).toMatchObject({
      lines: 2, omittedContainerLines: 1, containers: [{ container: 'web-1', lines: 1 }],
    });
  });

  it('limits previews but keeps the original line recoverable from the file', async () => {
    const long = row('web-1', date + 'Z', 'x'.repeat(15_000));
    const input = new Blob([long, '\n', row('db-1'), '\n', 'x'.repeat(16_000)]);
    const result = await processLogFile(input, { chunkSizeBytes: 127 });
    expect(result).toMatchObject({ parsedLines: 2, invalidLines: 1, dockerCompose: { lines: 2 } });
    expect(result.entries[0].metadata.previewTruncated).toBe(true);
    expect(result.entries[0].raw).toBe(long.slice(0, 4096));
    expect(result.issues[0].raw).toHaveLength(4096);
    expect(await input.slice(0, new Blob([long]).size).text()).toBe(long);
  });
});
