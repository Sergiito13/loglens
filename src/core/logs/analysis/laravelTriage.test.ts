import { describe, expect, it } from 'vitest';
import { firstLaravelProjectFrame, laravelProjectPath } from './laravelApplicationFrame';
import { LaravelExceptionRanking, type LaravelExceptionGroup } from './laravelExceptionRanking';
import { laravelTriage } from './laravelTriage';
import { processLogFile } from '../processing/processLogFile';

function group(exceptionClass: string, levelCounts: Record<string, number>, path?: string): LaravelExceptionGroup {
  return { exceptionClass, levelCounts, count: Object.values(levelCounts).reduce((a,b) => a+b, 0), location: path ? {path, line: 42} : null };
}

describe('Laravel diagnostic guidance', () => {
  it('prioritizes critical events over frequent errors and does not invent an area from a similar class name', () => {
    const hints = laravelTriage([
      group('Illuminate\\Database\\QueryException', { ERROR: 35 }, '/srv/vendor/laravel/framework/Connection.php'),
      group('App\\QueryException', { WARNING: 300, ERROR: 2 }),
      group('Illuminate\\Queue\\MaxAttemptsExceededException', { ALERT: 1 }, '/app/Jobs/Invoice.php'),
      group('RuntimeException', { NOTICE: 10 }),
    ]);
    expect(hints.map(item => [item.area, item.critical, item.errors])).toEqual([
      ['Colas y jobs', 1, 0], ['Base de datos', 0, 35], ['Sin área identificada', 0, 2],
    ]);
    expect(hints[1].origin?.label).toBe('Archivo en vendor');
    expect(hints[2]).toMatchObject({ origin: null, sample: null });
    expect(laravelTriage([group('RuntimeException', { WARNING: 3 })])).toEqual([]);
  });

  it('finds the first conventional app frame, ignoring vendor locations and frame arguments', () => {
    expect(laravelProjectPath('/srv/vendor/other/app/Jobs/Foreign.php')).toBeNull();
    expect(firstLaravelProjectFrame(
      '#0 /srv/vendor/package/app/Jobs/Foreign.php(20): call("/srv/app/Jobs/Invented.php")\n' +
      '#1 C:\\srv\\app\\Jobs\\Invoice.php(51): call("private value")\n' +
      '#2 /srv/routes/web.php(12): run()'
    )).toEqual({ path: 'C:\\srv\\app\\Jobs\\Invoice.php', line: 51 });
    expect(firstLaravelProjectFrame('#0 /srv/vendor/package/Foo.php(20): call("/srv/app/Jobs/Invented.php")')).toBeUndefined();
  });

  it('keeps only one trace example per exact group without changing the original location or counts', () => {
    const ranking = new LaravelExceptionRanking();
    const identity = { exceptionClass: 'RuntimeException', location: { path: '/srv/vendor/package/Foo.php', line: 20 } };
    ranking.add(identity, 'ERROR', '#0 /srv/app/Jobs/Invoice.php(51): call("secret")');
    ranking.add(identity, 'ERROR', '#0 /srv/app/Jobs/Reminder.php(31): call("secret")');
    expect(ranking.result().groups).toEqual([{
      ...identity, count: 2, levelCounts: { ERROR: 2 }, sampleProjectFrame: { path: '/srv/app/Jobs/Invoice.php', line: 51 },
    }]);
  });

  it('derives guidance from imported multiline events without exposing trace arguments or changing the preview cap', async () => {
    const input = [
      '[2026-12-20 09:35:12] production.ERROR: Query failed {"exception":"[object] (Illuminate\\\\Database\\\\QueryException(code: 0): Query failed at /srv/vendor/laravel/framework/Connection.php:824)',
      '[stacktrace]',
      '#0 /srv/vendor/laravel/framework/Connection.php(788): query("private value")',
      '#1 /srv/app/Repositories/OrderRepository.php(87): save("private value")',
      '"}',
    ].join('\n');
    const result = await processLogFile(new Blob([input]), { maxStoredEntries: 0, chunkSizeBytes: 27 });
    const hints = laravelTriage(result.laravel?.exceptionRanking.groups ?? []);
    expect(result.entries).toEqual([]);
    expect(hints).toMatchObject([{
      area: 'Base de datos', errors: 1, origin: { text: '/srv/vendor/laravel/framework/Connection.php:824' },
      sample: { text: 'app/Repositories/OrderRepository.php:87' },
    }]);
    expect(JSON.stringify(hints)).not.toContain('private value');
  });
});
