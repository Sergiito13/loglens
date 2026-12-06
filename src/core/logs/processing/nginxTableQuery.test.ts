import { expect, it } from 'vitest';
import { indexQuery, readPage } from './nginxTableQuery';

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
