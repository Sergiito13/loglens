import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { LogExplorer } from './LogExplorer';
import { redisRows } from '../../core/logs/parsers/fixtures/redisServerFixture';
import type { EditorRequest, EditorResponse } from '../../core/editor/types';

const file = new File([redisRows.join('\n')], 'redis.log');
const props = { file, format: 'Redis Server', problem: null, totalRecords: redisRows.length, onBack: () => {} };
afterEach(() => vi.unstubAllGlobals());

it('renders the exact PID control with its opening value and retains MongoDB text inputs', () => {
  const redis = renderToStaticMarkup(<LogExplorer {...props} formatId="redis-server" initialFilters={{ pid: '328' }} />);
  expect(redis).toMatch(/<input[^>]*aria-label="PID exacto"[^>]*value="328"[^>]*>/u);
  expect(redis).toContain('Filtrar rol redis');
  expect(redis).toContain('Filtrar nivel redis');
  const mongo = renderToStaticMarkup(<LogExplorer {...props} formatId="mongodb-json" initialFilters={{ component: 'NETWORK' }} />);
  expect(mongo).toMatch(/<input[^>]*aria-label="Componente exacto"[^>]*value="NETWORK"[^>]*>/u);
  expect(mongo).not.toContain('PID exacto');
});

it('uses the rendered PID filter query to locate only the matching physical line in the editor worker', async () => {
  vi.resetModules();
  const messages: EditorResponse[] = [];
  const scope = {
    onmessage: null as ((request: {data: EditorRequest}) => Promise<void>) | null,
    postMessage(message: EditorResponse) { messages.push(message); },
  };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: { type: 'open', file, formatId: 'redis-server', problem: null } });
  await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, query: { mode: 'all', text: '', filters: { pid: '328' } } } });
  const response = messages.find(message => message.type === 'page');
  expect(response?.page.totalItems).toBe(1);
  expect(response?.page.blocks.filter(block => block.kind === 'line')).toMatchObject([{ kind: 'line', row: { number: 3, text: redisRows[2] } }]);
});
