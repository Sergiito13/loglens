import { describe, expect, it } from 'vitest';
import { parseNginxErrorLine } from '../parsers/nginxError.parser';
import { nginxBackend, NginxBackendAggregator } from './nginxBackends';
import { scanMatches } from '../../editor/relatedIndex';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { processLogFile } from '../processing/processLogFile';

const line = (level: string, context: string) => `2026/11/15 22:46:37 [${level}] 1842#0: *2 event${context}`;
const upstream = (target: string) => `, upstream: "${target}"`;
const entry = (target: string) => parseNginxErrorLine(line('error', upstream(target)), 1)!;

describe('Nginx backends', () => {
  it('uses the upstream endpoint, not routes, hosts or spoofed quoted metadata', () => {
    expect(nginxBackend(entry('http://API.internal:8080/a?token=private'))).toBe('api.internal:8080');
    expect(nginxBackend(entry('fastcgi://[2001:DB8::3]:9000/a'))).toBe('[2001:db8::3]:9000');
    expect(nginxBackend(entry('fastcgi://unix:/run/app.sock:/checkout?q=a'))).toBe('unix:/run/app.sock');
    expect(nginxBackend(entry('http://upstream_pool'))).toBe('upstream_pool');
    const disguised = line('error', ', request: "GET / HTTP/1.1", referrer: "foo, upstream: \\"http://wrong/a\\""');
    expect(nginxBackend(parseNginxErrorLine(disguised, 1)!)).toBeNull();
    expect(nginxBackend(entry('http:///bad'))).toBeNull();
  });

  it('keeps three exact endpoints and accounts for others and missing separately', () => {
    const agg = new NginxBackendAggregator();
    for (const host of ['a','b','b','c','c','c','d','d','d','d']) agg.add(entry(`http://${host}/x`));
    agg.add(entry(''));
    expect(agg.result()).toEqual({ status: 'exact', top: [
      { backend: 'd', count: 4 }, { backend: 'c', count: 3 }, { backend: 'b', count: 2 },
    ], other: 1, missing: 1 });
  });

  it('does not present a partial ranking when the cardinality limit is exceeded', () => {
    const agg = new NginxBackendAggregator();
    for (let i = 0; i < 1025; i++) agg.add(entry(`http://service-${i}/x`));
    agg.add(entry(''));
    expect(agg.result()).toEqual({ status: 'limit', missing: 1 });
  });

  it('matches full-file counts and physical lines in the editor without partial host or level matches', async () => {
    const file = new Blob([[...Array<string>(10_001).fill(line('error', '')),
      line('error', upstream('http://127.0.0.1:8080/auth')),
      line('warn', upstream('http://127.0.0.1:8080/auth')),
      line('error', upstream('http://127.0.0.1:80801/auth')),
      line('error', upstream('http://127.0.0.1:8080/cart')),
    ].join('\n')]);
    const result = await processLogFile(file);
    const ranking = result.nginxSeverity?.levels.error?.backends;
    expect(ranking).toEqual({ status: 'exact', top: [
      { backend: '127.0.0.1:8080', count: 2 }, { backend: '127.0.0.1:80801', count: 1 },
    ], other: 0, missing: 10_001 });
    const adapter = getEditorAdapter('nginx-error');
    const query = { problem: null, backend: { level: 'error', backend: '127.0.0.1:8080' }, text: '', filters: {} };
    expect(await scanMatches(file, query, adapter)).toEqual([10_002, 10_005]);
    expect(await scanMatches(file, { ...query, text: '/cart' }, adapter)).toEqual([10_005]);
  });
});
