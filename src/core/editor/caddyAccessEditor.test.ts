import { describe, expect, it, vi } from 'vitest';
import { caddyRow } from '../logs/parsers/fixtures/caddyAccessFixture';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('caddy-access');
const query = { problem: null, text: '', filters: {} };
const request = { method: 'GET', uri: '/café?token=synthetic', host: 'shop.example' };
const file = new Blob(['\uFEFF', caddyRow({ status: 503, request }), '\r\n\r\n',
  caddyRow({ status: 502 }), '\n{broken}\n', caddyRow({ status: 0, msg: 'NOP' })]);

describe('Caddy original file editor', () => {
  it('combines status and exact domain, preserving standalone NOP', async () => {
    expect(await scanMatches(file, { ...query, filters: { status: '5xx', host: 'SHOP.EXAMPLE' } }, adapter, undefined, 7)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters: { status: 'nop' } }, adapter)).toEqual([5]);
  });

  it('searches normalized paths, not sensitive query strings, and inspects logged values', async () => {
    expect(await scanMatches(file, { ...query, text: 'synthetic' }, adapter)).toEqual([]);
    expect(await scanMatches(file, { ...query, text: '/café' }, adapter)).toEqual([1]);
    expect(inspectLogLine({ number: 31, text: caddyRow({ status: 502, request }), related: false, truncated: false }, adapter)).toMatchObject({
      badge: { label: 'HTTP 502', kind: 'http-5xx' },
      fields: expect.arrayContaining([expect.objectContaining({ id: 'durationMs', value: 125 })]),
    });
  });

  it('navigates to a raw line beyond the import preview', async () => {
    const messages: EditorResponse[] = [];
    vi.stubGlobal('self', {
      onmessage: null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') messages.push(message); },
    });
    try {
      vi.resetModules();
      await import('../../workers/logEditor.worker');
      const scope = globalThis.self as unknown as { onmessage(e: { data: EditorRequest }): Promise<void> };
      const last = caddyRow({ status: 504, request });
      const file = new File([(caddyRow() + '\r\n').repeat(5000), '\r\n', last], 'access.ndjson');
      await scope.onmessage({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: 5002 });
      await scope.onmessage({ data: { type: 'page', id: 1, offset: 0, focusLine: 5002,
        query: { mode: 'all', text: '', filters: { status: '5xx', host: 'shop.example' } } } });
      expect(messages.at(-1)).toMatchObject({ type: 'page', id: 1, page: { totalItems: 1,
        blocks: expect.arrayContaining([{ kind: 'line', row: expect.objectContaining({ number: 5002, text: last }) }]),
      } });
    } finally { vi.unstubAllGlobals(); }
  });
});
