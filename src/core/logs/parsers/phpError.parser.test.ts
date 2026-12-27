import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parsePhpErrorText, parsePhpErrorLine, createPhpErrorRecordReader } from './phpError.parser';
import { phpErrorRows } from './fixtures/phpErrorFixture';
import { parseLogText } from './parseLogText';

describe('native PHP Error Log', () => {
  it('detects native diagnostics with physical traces; keeps exact levels and source location', () => {
    const text = '\uFEFF' + phpErrorRows.join('\r\n');
    expect(detectLogFormat(text).format).toBe('php-error');
    const result = parsePhpErrorText(text);
    expect(result.totalNonEmptyLines).toBe(8);
    expect(result.issues).toEqual([]);
    expect(result.entries.map(e => e.lineNumber)).toEqual([1, 2, 7, 8]);
    expect(result.entries[0]).toMatchObject({ level: 'Warning', timestamp: '2026-12-27T10:11:12Z', metadata: { sourceFile: '/srv/demo/index.php', sourceLine: 12 } });
    expect(result.entries[1]).toMatchObject({ level: 'Fatal error', timestamp: '2026-12-27T09:12:13.000Z',
      metadata: { sourceFile: '/srv/demo/app.php', sourceLine: 45, exceptionClass: 'TypeError', endLineNumber: 6 } });
    expect(result.entries[1].metadata.trace).toContain('#1 {main}');
    expect(result.entries[2].timestamp).toBe('2026-12-27T10:13:14');
    expect(result.entries[2].metadata.logTimezone).toBe('Europe/Madrid');
    expect(result.entries[3].level).toBe('Notice');
    expect(parseLogText(text, 'php-error').format).toBe('php-error');
  });
  it('does not recognize code, arbitrary custom messages, invalid calendar or decorated FPM lines', () => {
    for (const line of ['<?php echo "PHP Warning";', '[27-Dec-2026 10:11:12] arbitrary message',
      '[31-Feb-2026 10:11:12 UTC] PHP Warning: invalid', '[27-Dec-2026 10:11:12 +2600] PHP Notice: bad offset',
      '[27-Dec-2026 10:11:12] [pool www] pid 123', '[27-Dec-2026 10:11:12] WARNING: [pool www] child 123 said into stderr: PHP Warning: msg']) {
      expect(parsePhpErrorLine(line, 1)).toBeNull();
      expect(detectLogFormat(line).format).not.toBe('php-error');
    }
  });
  it('allows matching timestamp prefixes on native trace lines, but does not absorb unrelated or orphan frames', () => {
    const head = '[27-Dec-2026 10:11:12 UTC] ';
    const result = parsePhpErrorText([head + 'PHP Fatal error: Uncaught Error: demo', head + 'PHP Stack trace:',
      head + 'PHP #0 {main}', head + 'PHP thrown in /srv/demo/main.php on line 4', '#1 orphan',
      head + 'PHP Warning: demo', 'Stack trace:', '#0 unrelated'].join('\n'));
    expect(result.entries.map(e => e.lineNumber)).toEqual([1, 6]);
    expect(result.entries[0].metadata).toMatchObject({ sourceFile: '/srv/demo/main.php', sourceLine: 4, endLineNumber: 4 });
    expect(result.issues.map(i => i.lineNumber)).toEqual([5, 7, 8]);
    expect(parsePhpErrorText([phpErrorRows[1], 'Stack trace:', '', '#0 gap'].join('\n')).issues.map(i => i.lineNumber)).toEqual([4]);
  });
  it('recognizes explicit native parse locations, namespaced exception classes and mixed-format rejection', () => {
    const prefix = '[27-Dec-2026 10:11:12 UTC] PHP ';
    expect(parsePhpErrorLine(prefix + 'Parse error: demo in Unknown on line 0', 1)?.metadata)
      .toMatchObject({ sourceFile: 'Unknown', sourceLine: 0 });
    expect(parsePhpErrorLine(prefix + 'Fatal error: Uncaught Demo\\Failure: test in C:\\demo\\test.php:15', 1)?.metadata)
      .toMatchObject({ sourceFile: 'C:\\demo\\test.php', sourceLine: 15, exceptionClass: 'Demo\\Failure' });
    expect(detectLogFormat([phpErrorRows[0], '[2026-12-27 10:11:12] local.ERROR: example'].join('\n')).format)
      .toBe('unknown');
  });
  it('bounds retained trace but keeps counts and physical range', () => {
    const records: { nonEmptyLines: number; entry: ReturnType<typeof parsePhpErrorLine> }[] = [];
    const reader = createPhpErrorRecordReader({ maxTraceChars: 12, onRecord: record => records.push(record), onIssue() {} });
    phpErrorRows.slice(1, 6).forEach((raw, i) => reader.push(raw, i + 2, 10 + i));
    reader.finish();
    expect(records[0].nonEmptyLines).toBe(5);
    expect(records[0].entry?.metadata).toMatchObject({ endLineNumber: 6, traceTruncated: true });
  });
});
