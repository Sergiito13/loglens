import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';
import { LARAVEL_FORMAT } from '../parsers/laravel.parser';
import { processLogFile } from '../processing/processLogFile';

const local = '[2026-12-11 08:15:32] local.INFO: Application ready';
const prod = '[2026-12-11 08:16:32] production.ERROR: Queue failed';
const nginx = '2026/12/11 08:16:32 [error] 1234#0: *15 connection failed';
const common = '192.0.2.10 - - [11/Dec/2026:08:16:32 +0000] "GET / HTTP/1.1" 200 512';
const combined = common + ' "-" "Mozilla/5.0"';

describe('Laravel log detection', () => {
  it.each(['laravel.log', 'laravel-2026-12-11.log', 'archived.txt'])(
    'recognizes the content even with filename %s',
    async (name) => {
      const file = new File([local + '\r\n' + prod], name);
      expect(await detectFileFormat(file)).toEqual({
        format: LARAVEL_FORMAT, name: 'Laravel / Monolog',
        confidence: 1, matchedLines: 2, sampledLines: 2,
      });
    },
  );

  it('does not dilute the score in a long trace', () => {
    const lines = [
      prod,
      '[stacktrace]',
      ...Array.from({ length: 80 }, (_, i) => '#' + i + ' /srv/shop/vendor/laravel/framework/src/W.php(42): run()'),
      '"}',
    ];
    expect(detectLogFormat(lines.join('\n'))).toMatchObject({
      format: LARAVEL_FORMAT, matchedLines: 50, sampledLines: 50,
    });
  });

  it('detects an exception even when the 64 KiB sample ends in a frame', async () => {
    const trace = [prod, '[stacktrace]', ...Array.from({ length: 600 }, (_, i) =>
      '#' + i + ' /srv/shop/' + 'directory/'.repeat(20) + 'Service.php(22): run()')].join('\n');
    const blob = new Blob([trace]);
    expect(blob.size).toBeGreaterThan(64 * 1024);
    expect(await detectFileFormat(blob)).toMatchObject({
      format: LARAVEL_FORMAT, matchedLines: 50, sampledLines: 50,
    });
  });

  it('requires a Laravel hint for a custom channel', () => {
    const custom = prod.replace('production.', 'orders.worker.');
    expect(detectLogFormat(custom).format).toBe('unknown');
    expect(detectLogFormat(custom + '\n[stacktrace]\n#0 /srv/vendor/laravel/framework/src/W.php(42): run()')
      .format).toBe(LARAVEL_FORMAT);
  });

  it('does not treat an orphan frame or a named JSON file as a Laravel log', async () => {
    expect(detectLogFormat('[stacktrace]\n#0 /srv/vendor/laravel/framework/W.php(42): run()').format)
      .toBe('unknown');
    expect((await detectFileFormat(new File(['{"message":"Failed"}'], 'laravel.log'))).format)
      .toBe('unknown');
  });

  it('rejects a sample with too much unrelated content', () => {
    expect(detectLogFormat([prod, 'garbage', 'truncated text', 'random text'].join('\n')).format)
      .toBe('unknown');
  });

  it.each([
    [nginx, 'nginx-error'],
    [common, 'http-access'],
    [combined, 'http-access'],
  ])('preserves established detection and rejects mixing with Laravel', (line, format) => {
    expect(detectLogFormat(line).format).toBe(format);
    expect(detectLogFormat([prod, line, prod].join('\n')).format).toBe('unknown');
  });

  it.each([
    '{"message":"Failed"}',
    prod.replace('production.', 'orders.worker.'),
    [prod, nginx, prod].join('\n'),
  ])('does not process unsupported or mixed logs as Laravel', async (content) => {
    await expect(processLogFile(new File([content], 'laravel.log'))).rejects.toThrow('LogLens no reconoce el formato');
  });
});
