import fixture from '../parsers/fixtures/php-fpm-native.slowlog?raw';
import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from '../parsers/parseLogText';
import { PHP_FPM_SLOW_FORMAT } from '../parsers/phpFpmSlowSyntax';
import { processLogFile } from './processLogFile';


describe('PHP-FPM slowlog streaming', () => {
  it('detects native text by content and rejects mixed and incomplete examples', () => {
    expect(detectLogFormat(fixture).format).toBe(PHP_FPM_SLOW_FORMAT);
    expect(detectLogFormat(fixture + '\n127.0.0.1 - - [18/Dec/2026:15:15:16 +0000] "GET / HTTP/1.1" 200 4').format).toBe('unknown');
    expect(detectLogFormat(fixture.split('\n').slice(0, 3).join('\n')).format).toBe('unknown');
  });

  it('preserves selected byte offsets, physical line accounting and wall time through BOM/CRLF and EOF', async () => {
    const raw = ('\ufeff' + fixture.replaceAll('\r\n', '\n').trimEnd().replace('demo', 'démó') + '\ndamaged line\n[18-Dec-2026 10:31:12] [pool www] pid 621\nscript_filename = /unknown.php').replaceAll('\n', '\r\n');
    const blob = new Blob([raw]);
    const anchors: Array<[number, number, string | undefined]> = [];
    const result = await processLogFile(blob, { chunkSizeBytes: 7, maxStoredEntries: 1, maxStoredIssues: 1 }, (line, byte, format) => anchors.push([line, byte, format]));
    const lines = raw.split('\r\n');
    const secondByte = new TextEncoder().encode(lines.slice(0, 6).join('\r\n') + '\r\n').length;
    expect(anchors).toEqual([[2, 5, PHP_FPM_SLOW_FORMAT], [7, secondByte, PHP_FPM_SLOW_FORMAT]]);
    expect(result.phpFpmSlow).toEqual({ events: 2, dumpFailures: 1, frames: 3 });
    expect(result).toMatchObject({ parsedLines: 8, invalidLines: 3, totalNonEmptyLines: 11, truncatedEntries: true, truncatedIssues: true });
    expect(result.entries[0]).toMatchObject({ timestamp: '2026-12-18T10:11:12', level: 'slow', metadata: { endLineNumber: 5, topFunction: 'execute', pid: 123 } });
    expect(result.entries[0].metadata.script).toContain('démó');
    const parsed = parseLogText(raw, PHP_FPM_SLOW_FORMAT);
    expect(parsed.entries[1]).toMatchObject({ timestamp: '2026-12-18T10:21:12.123456', metadata: { dumpFailed: true } });
    expect(parsed.issues).toHaveLength(3);
  });

  it('bounds retained text but keeps exact frame count and end line', async () => {
    const first = fixture.trimStart().split(/\r?\n/).slice(0, 4);
    const input = [...first, ...Array(1800).fill(first[2])].join('\n');
    const result = await processLogFile(new Blob([input]));
    expect(result.phpFpmSlow).toEqual({ events: 1, dumpFailures: 0, frames: 1802 });
    expect(result.entries[0].raw).toHaveLength(8192);
    expect(result.entries[0].metadata).toMatchObject({ endLineNumber: 1804, previewTruncated: true });
  });
});
