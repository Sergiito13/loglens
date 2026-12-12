import { expect, it } from 'vitest';
import { extractLaravelException, laravelExceptionKey } from '../parsers/laravelException';
import { LARAVEL_EXCEPTION_GROUP_LIMIT, LaravelExceptionRanking } from './laravelExceptionRanking';

const exception = (path: string, line = '12', name = 'App\\JobException') =>
  extractLaravelException('[object] (' + name + '(code: HY000): Retry at ' + path + ':' + line + ')')!;

it('normalizes Monolog escapes and Windows separators while preserving exact identity', () => {
  const win = exception(String.raw`C:\\work\\Billing Jobs\\Job.php`, '012', String.raw`\\App\\JobException`);
  expect(win).toEqual({ exceptionClass: 'App\\JobException', location: { path: 'C:/work/Billing Jobs/Job.php', line: 12 } });
  expect(exception(String.raw`C:\work\Billing Jobs\Job.php`)).toEqual(win);
  expect(exception(String.raw`\\\\host\\share\\Job.php`).location)
    .toEqual({ path: '\\\\host/share/Job.php', line: 12 });
  expect(exception(String.raw`\/srv\/jobs\/a\\b.php`).location).toEqual({ path: '/srv/jobs/a\\b.php', line: 12 });
  expect(exception('/srv/jobs/Job.php', '9007199254740993').location).toBeNull();
  const keys = [win, exception('C:/work/Billing Jobs/Job.php', '13'), exception('C:/work/Billing Jobs/job.php'),
    exception('C:/work/Billing Jobs/Job.php', '12', 'App\\JobExceptionOld'), exception('relative/Job.php')];
  expect(new Set(keys.map(laravelExceptionKey)).size).toBe(keys.length);
});

it('caps retained identities and keeps counting retained groups at every level', () => {
  const ranking = new LaravelExceptionRanking();
  for (let i = 0; i < LARAVEL_EXCEPTION_GROUP_LIMIT + 1; i++) ranking.add(exception('/jobs/' + i + '.php'), 'ERROR');
  ranking.add(exception('/jobs/0.php'), 'WARNING');
  ranking.add(exception('/jobs/' + LARAVEL_EXCEPTION_GROUP_LIMIT + '.php'), 'ERROR');
  ranking.add(exception('/' + 'a'.repeat(2_050)), 'ERROR');
  const result = ranking.result();
  expect(result.groups).toHaveLength(LARAVEL_EXCEPTION_GROUP_LIMIT);
  expect(result.omittedEvents).toBe(3);
  expect(result.groups[0]).toMatchObject({ count: 2, levelCounts: { ERROR: 1, WARNING: 1 } });
  expect(result.groups[1].count).toBe(1);
});
