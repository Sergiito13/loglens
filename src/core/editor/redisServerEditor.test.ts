import { afterEach, expect, it, vi } from 'vitest';
import { redisRows } from '../logs/parsers/fixtures/redisServerFixture';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

afterEach(() => vi.unstubAllGlobals());

it('filters exact role, PID and level, including the original physical line', async () => {
  const file = new File([[redisRows[0], '', ...redisRows.slice(1)].join('\r\n')], 'redis.log');
  const query = { problem: null, text: '', filters: {} };
  const adapter = getEditorAdapter('redis-server');
  expect(await scanMatches(file, { ...query, filters: { role: 'M', pid: '326' } }, adapter)).toEqual([1, 6]);
  expect(await scanMatches(file, { ...query, filters: { redisLevel: 'WARNING' } }, adapter)).toEqual([4]);
  expect(await scanMatches(file, { ...query, text: 'réplica' }, adapter)).toEqual([4]);
  const entry = adapter.parser.parseLine(redisRows[2], 4)!;
  expect(adapter.inspect(entry)).toMatchObject({ badge: { label: 'WARNING' }, fields: expect.arrayContaining([
    { id: 'pid', label: 'PID', value: '328' },
  ]) });
});

it('navigates from the dashboard warning through the actual editor worker', async () => {
  vi.resetModules();
  const file = new File([redisRows.join('\n')], 'redis.log');
  const messages: EditorResponse[] = [];
  const scope = {
    onmessage: null as ((request: {data: EditorRequest}) => Promise<void>) | null,
    postMessage(message: EditorResponse) { messages.push(message); },
  };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: { type: 'open', file, formatId: 'redis-server', problem: null } });
  await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, focusLine: 3, query: { mode: 'all', text: '', filters: { redisLevel: 'WARNING' } } } });
  const page = messages.find(message => message.type === 'page');
  expect(page).toMatchObject({ page: { totalItems: 1 } });
  expect(page?.page.blocks).toContainEqual(expect.objectContaining({ kind: 'line', row: expect.objectContaining({ number: 3, text: redisRows[2] }) }));
});
