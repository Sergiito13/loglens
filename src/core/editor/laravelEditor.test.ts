import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { buildLineIndex, readSelectedLines } from './lineIndex';
import { MAX_TRACE_CHARS, readLaravelTrace } from './laravelTrace';
import { createLaravelErrorPeakRange } from '../logs/processing/tableTimeRange';
import { scanMatches } from './relatedIndex';

const header = (message: string, level = 'ERROR', exception = '') =>
  '[2026-12-11 13:15:40] production.' + level + ': ' + message +
  (exception ? ' {"exception":"[object] (' + exception + '(code: 0): Internal context at /app/Jobs/Invoice.php:42)' : '');
const adapter = getEditorAdapter('laravel');
const query = { problem: null, text: '', filters: {} };
const frame = '#0 /app/Jobs/Invoice.php(42): Illuminate\\Queue\\Worker->process()';

describe('Laravel editor', () => {
  it('opens only ERROR headers in the inclusive peak interval, not trace frames or critical events', async () => {
    const file = new Blob([[
      header('before').replace('13:15:40', '13:15:39'),
      header('start'), '[stacktrace]', frame,
      header('alert', 'ALERT'),
      header('end').replace('13:15:40', '13:15:41'),
      header('after').replace('13:15:40', '13:15:42'),
    ].join('\n')]);
    const start = Date.UTC(2026, 11, 11, 13, 15, 40);
    expect(await scanMatches(file, { ...query, peakRange: createLaravelErrorPeakRange(start, start + 1000) }, adapter))
      .toEqual([2, 6]);
  });

  it('scopes related entries by exact class, source path, line and optional level', async () => {
    const make = (path: string, level = 'ERROR', name = 'App\\InvoiceException') =>
      header('Invoice failed', level, name).replace('/app/Jobs/Invoice.php:42', path);
    const file = new Blob([[
      make('C:\\\\work\\\\Invoice.php:42'), '[stacktrace]', frame, '"}',
      make('C:/work/Invoice.php:42', 'WARNING'),
      make('C:/work/Invoice.php:43'),
      make('C:/other/Invoice.php:42'),
      make('C:/work/Invoice.php:42', 'ERROR', 'App\\InvoiceExceptionOld'),
      make('Invoice.php:42'), '[stacktrace]', frame,
    ].join('\r\n')]);
    const exceptionClass = 'App\\InvoiceException';
    const location = { path: 'C:/work/Invoice.php', line: 42 };
    expect(await scanMatches(file, { ...query, laravelException: { exceptionClass, location } }, adapter, undefined, 73))
      .toEqual([1, 5]);
    expect(await scanMatches(file, { ...query, laravelException: { exceptionClass, location, level: 'ERROR' } }, adapter))
      .toEqual([1]);
    expect(await scanMatches(file, { ...query, laravelException: { exceptionClass, location: null } }, adapter))
      .toEqual([9]);
  });
  it('combines exact level and exception with case-insensitive message search, not context or frames', async () => {
    const file = new Blob([
      '\uFEFF', header('Invoice failed', 'ERROR', 'App\\\\InvoiceException'), '\r\n',
      '[stacktrace]\r\n', frame, '\r\n"}\r\n',
      header('Invoice failed', 'ERROR', 'App\\\\InvoiceExceptionOld'), '\r',
      header('Invoice failed', 'WARNING', 'App\\\\InvoiceException'), '\n',
      header('Sync cancelled', 'ERROR', 'App\\\\InvoiceException'),
    ]);
    const filters = { level: 'ERROR', exceptionClass: '\\App\\InvoiceException' };
    expect(await scanMatches(file, { ...query, text: 'INVOICE FAILED', filters }, adapter, undefined, 73)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters }, adapter)).toEqual([1, 7]);
    expect(await scanMatches(file, { ...query, text: 'Internal context' }, adapter)).toEqual([]);
    expect(await scanMatches(file, { ...query, text: 'Queue\\Worker' }, adapter)).toEqual([]);
    await expect(scanMatches(file, { ...query, filters: { exceptionClass: 'App::*' } }, adapter)).rejects.toThrow();
  });

  it('retains the original header beyond 10,000 lines and reads only its own trace', async () => {
    const earlier = Array.from({ length: 10_121 }, (_, i) => header('Processed job ' + i, 'INFO') + '\n').join('');
    const selected = header('Invoice failed 🧾', 'ERROR', 'App\\\\InvoiceException');
    const file = new Blob([earlier, selected, '\r\n[stacktrace]\r\n', frame, '\r\n\r\n#1 {main}\r\n"}\r\n',
      header('Other exception', 'ERROR', 'App\\\\OtherException'), '\r\n[stacktrace]\r\n#0 {main}']);
    const index = await buildLineIndex(file);
    const matches = await scanMatches(file, { ...query, text: 'Invoice failed' }, adapter);
    expect(matches).toEqual([10_122]);
    expect(await readSelectedLines(file, index, matches)).toEqual([{ number: 10_122, text: selected, truncated: false }]);
    expect(await readLaravelTrace(file, index, matches[0])).toEqual({
      firstLine: 10_123, lastLine: 10_127, text: '[stacktrace]\n' + frame + '\n\n#1 {main}\n"}', truncated: false,
    });
    expect(await readLaravelTrace(file, index, 10_124)).toBeNull();
    expect(await readLaravelTrace(file, index, 10_121)).toBeNull();
  });

  it('bounds displayed trace text without losing the exact physical end at EOF', async () => {
    const file = new Blob([header('Failed'), '\n[stacktrace]\n', ('#0 ' + 'x'.repeat(250) + '(42): foo()\n').repeat(2_000), '#1 {main}']);
    const trace = await readLaravelTrace(file, await buildLineIndex(file), 1);
    expect(trace).toMatchObject({ firstLine: 2, lastLine: 2_003, truncated: true });
    expect(trace!.text.length).toBeLessThanOrEqual(MAX_TRACE_CHARS);
  });
});
