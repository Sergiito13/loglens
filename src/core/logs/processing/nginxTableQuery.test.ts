import { expect, it } from 'vitest';
import { indexQuery, readPage } from './nginxTableQuery';
import { createTableTimeRange, formatTableTimeRange } from './tableTimeRange';

it('paginates physical source lines and searches beyond the retained sample', async () => {
  const lines = Array.from({ length: 12503 }, (_, i) => {
    const n = i + 1;
    if (n === 50 || n === 10005) return 'invalid-only';
    const mark = n === 12345;
    return `2026/11/13 08:15:32 [${mark ? 'warn' : 'error'}] 12#0: ${mark ? 'é'.repeat(17000) + ' único-marcador' : n}`;
  });
  const file = new Blob([lines.join('\r\n')]);
  const all = { text: '', levels: [] };
  const full = await indexQuery(file, all);
  expect(full.total).toBe(12501);
  expect((await readPage(file, all, full, 500)).map((row) => row.lineNumber)).toEqual([12503]);
  const match = { text: 'ÚNICO-MARCADOR', levels: ['warn'] };
  const found = await indexQuery(file, match);
  expect(found.total).toBe(1);
  expect((await readPage(file, match, found, 0))[0].raw).toBe(lines[12344]);
  expect((await readPage(file, match, found, 0))[0].lineNumber).toBe(12345);
  expect((await indexQuery(file, { ...match, levels: ['error'] })).total).toBe(0);
  expect((await indexQuery(file, { ...all, text: 'invalid-only' })).total).toBe(0);
});

it('matches both minute boundaries across midnight in file order and composes other filters', async () => {
  const file = new Blob([
    [
      '2026/12/07 00:01:00 [error] 12#0: target after',
      '2026/12/07 00:00:59 [error] 12#0: target end second',
      '2026/12/06 23:58:59 [error] 12#0: target before',
      'malformed',
      '2026/12/06 23:59:00 [error] 12#0: target start second',
      '2026/12/07 00:00:00 [warn] 12#0: target wrong level',
      '2026/12/07 00:00:00 [error] 12#0: wrong message',
    ].join('\n'),
  ]);
  const range = { from: '2026-12-06T23:59', through: '2026-12-07T00:00' };
  const timeOnly = { text: '', levels: [], range };
  const combined = { ...timeOnly, text: 'TARGET', levels: ['error'] };
  const allMatches = await indexQuery(file, timeOnly);
  expect(allMatches.total).toBe(4);
  expect((await readPage(file, timeOnly, allMatches, 0)).map((row) => row.lineNumber)).toEqual([
    2, 5, 6, 7,
  ]);
  const filtered = await indexQuery(file, combined);
  expect(filtered.total).toBe(2);
  expect((await readPage(file, combined, filtered, 0)).map((row) => row.lineNumber)).toEqual([
    2, 5,
  ]);
});

it('validates calendar fields without assuming a timezone and shows dates across midnight', () => {
  expect(createTableTimeRange('2027-02-29T04:00', '2027-03-01T04:15')).toBeNull();
  expect(createTableTimeRange('2026-12-07T12:50', '2026-12-07T12:40')).toBeNull();
  expect(createTableTimeRange('2026-12-07T12:40Z', '2026-12-07T12:50')).toBeNull();
  const same = createTableTimeRange('2026-12-07T12:40', '2026-12-07T12:40');
  expect(same && formatTableTimeRange(same)).toBe('12:40–12:40');
  const crossing = createTableTimeRange('2028-02-29T23:59', '2028-03-01T00:12');
  expect(crossing && formatTableTimeRange(crossing)).toBe('29/02/2028 23:59 – 01/03/2028 00:12');
});
