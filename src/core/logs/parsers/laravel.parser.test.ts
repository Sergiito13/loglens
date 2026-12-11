import { describe, expect, it } from 'vitest';
import { LARAVEL_FORMAT, parseLaravelLine } from './laravel.parser';
import { parseLogText } from './parseLogText';

const header = '[2026-12-11 08:15:32] production.ERROR: Database unavailable';
const errorWithContext = header + String.raw` {"exception":"[object] (Illuminate\\Database\\QueryException(code: HY000): Database unavailable at /srv/shop/vendor/laravel/framework/src/Connection.php:87)`;

describe('Laravel text parser', () => {
  it('treats a 40-line exception as one event and preserves both line numbers', () => {
    const frames = Array.from({ length: 37 }, (_, i) => '#' + i + ' /srv/shop/app/Service.php(22): run()');
    const input = [
      '', errorWithContext, '[stacktrace]', ...frames, '"}',
      '', '[2026-12-11 08:15:33] production.INFO: Retried connection {"queue":"default"}',
    ].join('\r\n');

    const parsed = parseLogText('\uFEFF' + input, LARAVEL_FORMAT);

    expect(parsed.totalNonEmptyLines).toBe(41);
    expect(parsed.issues).toEqual([]);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0]).toMatchObject({
      lineNumber: 2,
      timestamp: '2026-12-11T08:15:32',
      level: 'ERROR',
      raw: errorWithContext,
      message: 'Database unavailable',
      metadata: {
        channel: 'production',
        exceptionClass: 'Illuminate\\Database\\QueryException',
        endLineNumber: 41,
        trace: ['[stacktrace]', ...frames, '"}'].join('\n'),
      },
    });
    expect(parsed.entries[1]).toMatchObject({
      lineNumber: 43, level: 'INFO', metadata: { endLineNumber: 43 },
    });
  });

  it('attaches nested exceptions and flushes an incomplete last trace at EOF', () => {
    const lines = [
      errorWithContext,
      '[stacktrace]',
      '#0 [internal function]: refresh()',
      '',
      '[previous exception] [object] (PDOException(code: HY000): Connection failed)',
      '[stacktrace]',
      '#0 /srv/shop/app/Service.php(22): connect()',
    ];
    const result = parseLogText(lines.join('\r'), LARAVEL_FORMAT);
    expect(result.issues).toEqual([]);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].metadata).toMatchObject({
      endLineNumber: 7,
      trace: lines.slice(1).join('\n'),
    });
  });

  it('keeps prepended and detached trace lines or unrelated lines as issues', () => {
    const invalid = '#0 /srv/shop/app/Service.php(22): call()';
    const result = parseLogText([
      invalid, header, '[stacktrace]', '#0 {main}', '"}', invalid, 'garbage',
      '[2026-12-11 08:15:33] local.WARNING: Still processing',
    ].join('\n'), LARAVEL_FORMAT);
    expect(result.entries.map((entry) => entry.lineNumber)).toEqual([2, 8]);
    expect(result.issues.map((issue) => issue.lineNumber)).toEqual([1, 6, 7]);
    expect(result.totalNonEmptyLines).toBe(8);
  });

  it.each(['DEBUG', 'INFO', 'NOTICE', 'WARNING', 'ERROR', 'CRITICAL', 'ALERT', 'EMERGENCY'])(
    'reads the %s level and retains the wall time',
    (level) => expect(parseLaravelLine('[2024-02-29 01:02:03] local.' + level + ': job', 12))
      .toMatchObject({ lineNumber: 12, timestamp: '2024-02-29T01:02:03', level }),
  );

  it.each([
    '[2026-02-29 08:15:32] production.ERROR: wrong day',
    '[2026-11-31 08:15:32] production.ERROR: wrong day',
    '[2026-12-11 24:00:00] production.ERROR: wrong clock',
    '[2026-12-11 08:15:32] production.WARN: wrong level',
    '[2026-12-11 08:15:32] production.INFO:   ',
    '{"message":"Not a text record"}',
    '[2026-12-11 08:15:32] production',
  ])('does not parse %s', (raw) => expect(parseLaravelLine(raw, 1)).toBeNull());
});
