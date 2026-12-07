import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { parseNginxErrorLine } from '../parsers/nginxError.parser';
import { processLogFile } from '../processing/processLogFile';
import { matchesNginxRoute, NginxRouteAggregator } from './nginxRoutes';

function log(level: string, context: string, time = '12:00:00') {
  return '2026/12/07 ' + time + ' [' + level + '] 11#11: *1 upstream timed out' + context;
}
function request(target: string, method = 'GET') {
  return ', client: 192.0.2.1, server: example.test, request: "' + method + ' ' + target + ' HTTP/1.1", host: "example.test"';
}
const users = { method: 'GET', path: '/api/users' };

describe('Nginx route errors', () => {
  it('uses the exact request method and path, ignoring only the query', () => {
    const accept = (context: string, level = 'error') =>
      matchesNginxRoute(parseNginxErrorLine(log(level, context), 1)!, users);
    expect(accept(request('/api/users?limit=1'))).toBe(true);
    expect(accept(request('https://example.test/api/users?limit=1'))).toBe(true);
    expect(accept(request('/api/users-old'))).toBe(false);
    expect(accept(request('/api/Users'))).toBe(false);
    expect(accept(request('/api/users', 'POST'))).toBe(false);
    expect(accept(request('/api%2Fusers'))).toBe(false);
    expect(accept(', request: "GET /api/users"')).toBe(false);
    expect(accept(', upstream: "https://example.test/api/users", referrer: "https://example.test/api/users"')).toBe(false);
    expect(accept(String.raw`, referrer: "spam, request: \"GET /api/users HTTP/1.1\""`)).toBe(false);
    expect(accept(', open() "/api/users" failed')).toBe(false);
    for (const level of ['debug', 'info', 'notice', 'warn']) expect(accept(request('/api/users'), level)).toBe(false);
    for (const level of ['error', 'crit', 'alert', 'emerg']) expect(accept(request('/api/users'), level)).toBe(true);
  });

  it('counts exact routes across the full file and opens the same physical lines in the editor', async () => {
    const filler = log('warn', request('/api/users'));
    const lines = [
      ...Array<string>(10_001).fill(filler),
      '',
      log('error', request('/api/users?limit=1'), '14:00:00'),
      log('crit', request('/api/users?limit=2'), '10:00:00'),
      log('alert', request('/api/users-old')),
      log('error', request('/api/users', 'POST')),
      log('error', ', upstream: "https://example.test/api/users"'),
    ];
    const file = new Blob(['\uFEFF', lines.join('\r\n')]);
    const result = await processLogFile(file);
    expect(result.entries).toHaveLength(10_000);
    const ranking = result.nginxRoutes;
    expect(ranking?.status).toBe('exact');
    if (ranking?.status !== 'exact') throw new Error('Expected an exact ranking');
    expect(ranking.routes).toHaveLength(3);
    const top = ranking.routes[0];
    expect(top).toMatchObject({
      ...users, count: 2, firstSeen: '2026-12-07T10:00:00', lastSeen: '2026-12-07T14:00:00',
      patterns: [{ id: 'upstream-timeout', count: 2 }], example: lines[10_002],
    });
    const adapter = getEditorAdapter('nginx-error');
    expect(await scanMatches(file, { route: users, problem: null, text: '', filters: {} }, adapter)).toEqual([10_003, 10_004]);
    for (const route of ranking.routes) {
      expect(await scanMatches(file, { route, problem: null, text: '', filters: {} }, adapter)).toHaveLength(route.count);
    }
    expect(await scanMatches(file, { route: users, problem: null, text: 'limit=2', filters: { severity: 'crit' } }, adapter)).toEqual([10_004]);
  });

  it('withholds the ranking when exact aggregation exceeds its memory budget', () => {
    for (const targets of [['/a', '/b', '/c'], ['/' + 'a'.repeat(2048)]]) {
      const aggregator = new NginxRouteAggregator(2);
      for (const target of targets) aggregator.add(parseNginxErrorLine(log('error', request(target)), 1)!);
      expect(aggregator.result()).toEqual({ status: 'limit' });
    }
  });
});
