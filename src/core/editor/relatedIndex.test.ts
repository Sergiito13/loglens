import { describe, expect, it } from 'vitest';
import { buildMatchPage, containsLine, matchDensity, scanMatches } from './relatedIndex';
import { buildLineIndex, readSelectedLines } from './lineIndex';
import { getEditorAdapter } from './adapters/registry';
import type { EditorAdapter } from './adapters/types';
const prefix = '2026/11/04 09:00:11 [error] 1500#3: *10011 ';
const denied = prefix + 'open() failed (13: Permission denied), client: 192.0.2.1';
const connect = prefix + 'connect() failed (111: Connection refused)';
const adapter = getEditorAdapter('nginx-error');
const query = { problem: 'permission-denied' as const, text: '', filters: {} };

describe('full-file related editor', () => {
  it('uses the same first matching pattern as the diagnostic aggregator', async () => {
    const file = new Blob([denied + '\r\n' + connect + '\r' + prefix + 'connect() failed: permission denied\n' + denied]);
    expect(await scanMatches(file, query, adapter, undefined, 7)).toEqual([1, 4]);
  });
  it('preserves physical line numbers with blanks, invalid lines and UTF-8', async () => {
    const file = new Blob(['\uFEFF' + denied + '\r\n\r\nincorrecto ñ\r' + denied]);
    expect(await scanMatches(file, query, adapter, undefined, 1)).toEqual([1, 4]);
    const index = await buildLineIndex(file, undefined, 1);
    expect((await readSelectedLines(file, index, [1, 4])).map((r) => r.text)).toEqual([denied, denied]);
  });
  it('finds a problem after the first ten thousand lines', async () => {
    const file = new Blob([(connect + '\n').repeat(10001), denied]);
    expect(await scanMatches(file, query, adapter)).toEqual([10002]);
    expect((await readSelectedLines(file, await buildLineIndex(file), [10002]))[0].text).toBe(denied);
  });
  it('filters by severity and text, and searches invalid physical lines in raw mode', async () => {
    const file = new Blob([denied + '\n' + denied.replace('[error]', '[warn]') + '\ninvalid needle']);
    expect(await scanMatches(file, { ...query, text: '192.0.2.1', filters: { severity: 'warn' } }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { problem: null, text: 'NEEDLE', filters: {} }, adapter)).toEqual([3]);
  });
  it('filters the entire file by the exact upstream endpoint, across paths and levels', async () => {
    const withBackend = (target: string) => connect + ', upstream: "' + target + '"';
    const file = new Blob([
      withBackend('http://API.EXAMPLE.COM:8080/orders') + '\n',
      withBackend('http://api.example.com:80800/orders') + '\n',
      withBackend('http://api.example.com:8081/orders') + '\n',
      denied + ', referrer: "http://api.example.com:8080/orders"\n',
      (denied + '\n').repeat(10000),
      withBackend('http://api.example.com:8080/health?probe=1').replace('[error]', '[warn]'),
    ]);
    const backendQuery = { problem: null, text: '', filters: {}, backendEndpoint: 'api.example.com:8080' };
    expect(await scanMatches(file, backendQuery, adapter)).toEqual([1, 10005]);
    expect(await scanMatches(file, { ...backendQuery, filters: { severity: 'warn' } }, adapter)).toEqual([10005]);
    expect(await scanMatches(file, { ...backendQuery, backend: { backend: 'api.example.com:8080', level: 'error' } }, adapter)).toEqual([1]);
  });
  it('covers all physical lines across match pages without duplicates', () => {
    const matches = Array.from({ length: 41 }, (_, i) => 2 * i + 2);
    const blocks = [...buildMatchPage(matches, 0, 85), ...buildMatchPage(matches, 40, 85)];
    const numbers = blocks.flatMap((b) => b.kind === 'line' ? [b.number] : Array.from({ length: b.last - b.first + 1 }, (_, i) => b.first + i));
    expect(numbers).toEqual(Array.from({ length: 85 }, (_, i) => i + 1));
    expect(containsLine(matches, 82)).toBe(true);
    expect(containsLine(matches, 81)).toBe(false);
    expect(matchDensity(matches, 85, 10).reduce((a,b) => a+b,0)).toBe(41);
  });
});

// Synthetic format: proves the scanner uses the injected parser and classifier,
// without claiming support for any additional real-world log format yet.
const synthetic: EditorAdapter = {
  format: 'test-format',
  syntax: [],
  filters: [
    {
      id: 'priority', label: 'Priority', allLabel: 'All priorities',
      options: ['HIGH', 'LOW'].map((value) => ({ value, label: value })),
      matches: (entry, value) => entry.level === value,
    },
    {
      id: 'component', label: 'Component', allLabel: 'All components',
      options: ['DISK', 'NETWORK'].map((value) => ({ value, label: value })),
      matches: (entry, value) => entry.metadata.component === value,
    },
  ],
  problems: [{ id: 'disk-fault', label: 'Disk fault', test: /DISK/ }],
  parser: {
    format: 'test-format',
    parseLine(raw, lineNumber) {
      const match = /^(HIGH|LOW)\|(.*)$/.exec(raw);
      if (!match) return null;
      return { lineNumber, format: 'test-format', timestamp: null, level: match[1], message: match[2], raw, metadata: { component: match[2].split(' ')[0] } };
    },
  },
  inspect(entry) {
    return { message: entry.message, fields: [], actions: [] };
  },
  classifyProblem(entry) {
    return entry.message.includes('DISK') ? 'disk-fault' : null;
  },
};

describe('format-independent editor engine', () => {
  it('uses the injected format parser and problem classifier', async () => {
    const file = new Blob(['HIGH|DISK full\nLOW|DISK slow\ninvalid DISK\nHIGH|NETWORK down']);
    expect(await scanMatches(file, { problem: 'disk-fault', text: '', filters: {} }, synthetic)).toEqual([1, 2]);
    expect(await scanMatches(file, { problem: 'disk-fault', text: 'slow', filters: { priority: 'LOW' } }, synthetic)).toEqual([2]);
    expect(await scanMatches(file, { problem: null, text: '', filters: { priority: 'HIGH' } }, synthetic)).toEqual([1, 4]);
  });
  it('keeps literal search independent of format parsing', async () => {
    const file = new Blob(['invalid needle\nHIGH|needle\nLOW|other']);
    expect(await scanMatches(file, { problem: null, text: 'NEEDLE', filters: {} }, synthetic)).toEqual([1, 2]);
  });
  it('combines format-specific filters, a problem and literal search across the file', async () => {
    const file = new Blob(['HIGH|DISK full\r\nLOW|DISK full\nHIGH|NETWORK full\nHIGH|DISK slow\ninvalid DISK full\nHIGH|DISK FULL']);
    const filters = { priority: 'HIGH', component: 'DISK' };
    expect(await scanMatches(file, { problem: null, text: '', filters }, synthetic, undefined, 7)).toEqual([1, 4, 6]);
    expect(await scanMatches(file, { problem: 'disk-fault', text: 'full', filters }, synthetic, undefined, 7)).toEqual([1, 6]);
    expect(await scanMatches(file, { problem: null, text: 'full', filters: { priority: 'LOW', component: 'NETWORK' } }, synthetic)).toEqual([]);
  });
  it('does not parse raw text when neither filters nor a problem are active', async () => {
    const unparsed = { ...synthetic, parser: { ...synthetic.parser, parseLine: () => { throw new Error('must not parse'); } } };
    expect(await scanMatches(new Blob(['invalid needle\nHIGH|needle']), { problem: null, text: 'needle', filters: {} }, unparsed)).toEqual([1, 2]);
  });
  it('resolves registered identifiers and rejects unsupported formats explicitly', () => {
    expect(getEditorAdapter('nginx-error').format).toBe('nginx-error');
    expect(getEditorAdapter('apache-error').format).toBe('apache-error');
    expect(() => getEditorAdapter('unsupported-format')).toThrow();
  });
});
