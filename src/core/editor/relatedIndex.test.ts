import { describe, expect, it } from 'vitest';
import { buildMatchPage, containsLine, matchDensity, scanMatches } from './relatedIndex';
import { buildLineIndex, readSelectedLines } from './lineIndex';
import { getEditorAdapter } from './adapters/registry';
import type { EditorAdapter } from './adapters/types';
const prefix = '2026/11/04 09:00:11 [error] 1500#3: *10011 ';
const denied = prefix + 'open() failed (13: Permission denied), client: 192.0.2.1';
const connect = prefix + 'connect() failed (111: Connection refused)';
const adapter = getEditorAdapter('nginx-error');
const query = { problem: 'permission-denied' as const, text: '', level: 'all' };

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
    expect(await scanMatches(file, { ...query, text: '192.0.2.1', level: 'warn' }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { problem: null, text: 'NEEDLE', level: 'all' }, adapter)).toEqual([3]);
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
  problems: [{ id: 'disk-fault', label: 'Disk fault', test: /DISK/ }],
  parser: {
    format: 'test-format',
    parseLine(raw, lineNumber) {
      const match = /^(HIGH|LOW)\|(.*)$/.exec(raw);
      if (!match) return null;
      return { lineNumber, format: 'test-format', timestamp: null, level: match[1], message: match[2], raw, metadata: {} };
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
    expect(await scanMatches(file, { problem: 'disk-fault', text: '', level: 'all' }, synthetic)).toEqual([1, 2]);
    expect(await scanMatches(file, { problem: 'disk-fault', text: 'slow', level: 'LOW' }, synthetic)).toEqual([2]);
    expect(await scanMatches(file, { problem: null, text: '', level: 'HIGH' }, synthetic)).toEqual([1, 4]);
  });
  it('keeps literal search independent of format parsing', async () => {
    const file = new Blob(['invalid needle\nHIGH|needle\nLOW|other']);
    expect(await scanMatches(file, { problem: null, text: 'NEEDLE', level: 'all' }, synthetic)).toEqual([1, 2]);
  });
  it('resolves registered identifiers and rejects unsupported formats explicitly', () => {
    expect(getEditorAdapter('nginx-error').format).toBe('nginx-error');
    expect(() => getEditorAdapter('apache-error')).toThrow();
  });
});
