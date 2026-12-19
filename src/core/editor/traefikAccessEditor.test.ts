import { describe, expect, it, vi } from 'vitest';
import { traefikRow } from '../logs/parsers/fixtures/traefikAccessFixture';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('traefik-access');
const query = { problem: null, text: '', filters: {} };
const file = new Blob(['\uFEFF', traefikRow({ OriginStatus: 0, DownstreamStatus: 503 }), '\r\n\r\n',
  traefikRow({ OriginStatus: undefined, DownstreamStatus: 503 }), '\n',
  '{broken}\n', traefikRow({ OriginStatus: 500, DownstreamStatus: 503, ServiceName: 'alt@docker' })]);

describe('Traefik original file editor', () => {
  it('combines status, router and service filters without conflating absent and zero origin', async () => {
    const filters = { downstreamStatus: '5xx', router: 'demo@docker', service: 'api@docker' };
    expect(await scanMatches(file, { ...query, filters }, adapter, undefined, 7)).toEqual([1, 3]);
    expect(await scanMatches(file, { ...query, filters: { ...filters, originStatus: 'zero' } }, adapter)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters: { ...filters, originStatus: 'missing' } }, adapter)).toEqual([3]);
    expect(await scanMatches(file, { ...query, filters: { originStatus: '5xx' } }, adapter)).toEqual([5]);
  });

  it('uses clean paths in structured search and reveals details in the inspector', async () => {
    expect(await scanMatches(file, { ...query, text: '?demo=' }, adapter)).toEqual([]);
    expect(await scanMatches(file, { ...query, text: '/demo' }, adapter)).toEqual([1, 3, 5]);
    const text = traefikRow({ OriginStatus: 0, DownstreamStatus: 502 });
    expect(inspectLogLine({ number: 31, text, related: false, truncated: false }, adapter)).toMatchObject({
      badge: { label: 'HTTP 502', kind: 'http-5xx' },
      fields: expect.arrayContaining([expect.objectContaining({ id: 'originStatus', value: '0 (sin proxy al backend)' })]),
    });
  });

  it('opens the actual original record beyond the retained preview', async () => {
    const messages: EditorResponse[] = [];
    vi.stubGlobal('self', {
      onmessage: null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') messages.push(message); },
    });
    try {
      vi.resetModules();
      await import('../../workers/logEditor.worker');
      const scope = globalThis.self as unknown as { onmessage(e: { data: EditorRequest }): Promise<void> };
      const last = traefikRow({ RequestPath: '/late', DownstreamStatus: 504, OriginStatus: 502 });
      const file = new File([(traefikRow() + '\r\n').repeat(5000), '\r\n', last], 'access.ndjson');
      await scope.onmessage({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: 5002 });
      await scope.onmessage({ data: { type: 'page', id: 1, offset: 0, focusLine: 5002,
        query: { mode: 'all', text: '', filters: { downstreamStatus: '5xx' } } } });
      expect(messages.at(-1)).toMatchObject({ type: 'page', id: 1, page: { totalItems: 1,
        blocks: expect.arrayContaining([{ kind: 'line', row: expect.objectContaining({ number: 5002, text: last }) }]),
      } });
    } finally { vi.unstubAllGlobals(); }
  });
});
