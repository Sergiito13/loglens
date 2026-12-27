import { afterEach, expect, it, vi } from 'vitest';
import { haproxyRows } from '../logs/parsers/fixtures/haproxyHttpFixture';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

afterEach(() => vi.unstubAllGlobals());

it('finds exact backend/server identities, status and termination; retains physical source lines', async () => {
  const file = new File([[haproxyRows[0], '', ...haproxyRows.slice(1)].join('\r\n')], 'haproxy.log');
  const query = { problem: null, text: '', filters: {} };
  const adapter = getEditorAdapter('haproxy-http');
  expect(await scanMatches(file, { ...query, filters: { haproxyBackend: 'web', haproxyServer: 'srv1' } }, adapter)).toEqual([1]);
  expect(await scanMatches(file, { ...query, filters: { haproxyStatus: '4xx' } }, adapter)).toEqual([4,5]);
  expect(await scanMatches(file, { ...query, filters: { haproxyStatus: '503', haproxyTermination: 'sH--' } }, adapter)).toEqual([3]);
  const entry = adapter.parser.parseLine(haproxyRows[2], 4)!;
  expect(adapter.inspect(entry)).toMatchObject({ badge: { label: 'HTTP 400' }, fields: expect.arrayContaining([
    { id: 'connectMs', label: 'Conexión Tc (ms)', value: 'No medido' },
  ]) });
  const partial = adapter.inspect(adapter.parser.parseLine(haproxyRows[3], 5)!);
  expect(partial.fields.find(field => field.id === 'activeMs')?.value).toBe('+8 (parcial)');
});

it('navigates to the source response in the actual editor worker', async () => {
  vi.resetModules();
  const file = new File([haproxyRows.join('\n')], 'haproxy.log');
  const messages: EditorResponse[] = [];
  const scope = {
    onmessage: null as ((request: {data: EditorRequest}) => Promise<void>) | null,
    postMessage(message: EditorResponse) { messages.push(message); },
  };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: { type: 'open', file, formatId: 'haproxy-http', problem: null } });
  await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, focusLine: 2, query: { mode: 'all', text: '', filters: { haproxyStatus: '503' } } } });
  const page = messages.find(message => message.type === 'page');
  expect(page).toMatchObject({ page: { totalItems: 1 } });
  expect(page?.page.blocks).toContainEqual(expect.objectContaining({ kind: 'line', row: expect.objectContaining({ number: 2, text: haproxyRows[1] }) }));
});
