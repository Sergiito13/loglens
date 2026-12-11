import { expect, it } from 'vitest';
import { parseHttpAccessLine } from '../parsers/httpAccess.parser';
import { indexHttpAccessQuery, readHttpAccessPage } from '../processing/httpAccessTableQuery';
import { HttpAccessRouteAggregator, httpAccessPath } from './httpAccessRoutes';

const line = (target: string, method = 'GET') =>
  '192.0.2.7 - - [11/Dec/2026:15:31:27 +0100] "' + method + ' ' + target + ' HTTP/1.1" 200 512';

it('groups raw paths without query parameters and keeps similarly named paths distinct', () => {
  const routes = new HttpAccessRouteAggregator();
  ['/api/users?a=1', '/api/users-old', '/api/users?a=2', 'https://example.test/api/users?x=3', '*', 'example.test:443']
    .forEach((target, i) => routes.add(parseHttpAccessLine(line(target), i + 1)!));
  expect(routes.result()).toEqual({
    kind: 'exact', withPath: 4, routes: [{ path: '/api/users', count: 3 }, { path: '/api/users-old', count: 1 }],
  });
  expect(httpAccessPath('/a/%2F/../b?x=1')).toBe('/a/%2F/../b');
  expect(httpAccessPath('https://example.test?x=1')).toBe('/');
  expect(httpAccessPath(undefined)).toBeNull();
});

it('does not present a partial ranking as exact when the route budget is exceeded', () => {
  const routes = new HttpAccessRouteAggregator();
  for (let i = 0; i < 4100; i++) routes.add(parseHttpAccessLine(line('/item/' + i), i + 1)!);
  expect(routes.result()).toEqual({ kind: 'limit', withPath: 4100 });
});

it('uses the same exact path in the table beyond line 10,000', async () => {
  const file = new Blob([[...Array<string>(10_001).fill(line('/api/users-old')), line('/api/users?x=1'), line('https://example.test/api/users?x=2', 'POST')].join('\r\n')]);
  const query = { text: '', path: '/api/users' };
  const index = await indexHttpAccessQuery(file, query);
  expect(index.total).toBe(2);
  expect((await readHttpAccessPage(file, query, index, 0)).map((row) => row.lineNumber)).toEqual([10_002, 10_003]);
});
