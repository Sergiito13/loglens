import { describe, expect, it, vi } from 'vitest';
import { ASPNET_CORE_ERROR_FILTER } from './adapters/aspnetCoreJson.adapter';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('aspnet-core-json');
const line = (fields: Record<string, unknown> = {}) => JSON.stringify({
  EventId: 2003,
  LogLevel: 'Error',
  Category: 'Demo.Checkout',
  Message: 'No se pudo guardar',
  ...fields,
});
const start = { problem: null, text: '', filters: {} };

describe('ASP.NET Core JSON log editor', () => {
  it('combines exact filters and searches decoded exceptions with original line numbers', async () => {
    const failed = line({ Exception: 'System.InvalidOperationException: petición "inválida"\r\n   at Demo.Save()' });
    const blob = new Blob(['\uFEFF', failed, '\r\n\r\n',
      line({ Category: 'Demo.Checkout.Jobs', Exception: 'System.Exception: demo' }), '\r\n',
      'not json', '\r\n',
      line({ LogLevel: 'Critical', EventId: -17, Exception: 'System.Exception: otro error' }), '\n',
      line({ LogLevel: 'Warning', EventId: 0, Message: 'Se reintenta' })]);
    const filters = { level: ASPNET_CORE_ERROR_FILTER, category: 'Demo.Checkout', eventId: '2003', exception: 'with' };
    expect(await scanMatches(blob, { ...start, filters, text: '"inválida"' }, adapter, undefined, 7)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, text: 'at demo.save()' }, adapter)).toEqual([1]);
    expect(await scanMatches(blob, { ...start, filters: { level: ASPNET_CORE_ERROR_FILTER } }, adapter)).toEqual([1, 3, 5]);
    expect(await scanMatches(blob, { ...start, filters: { eventId: '-17' } }, adapter)).toEqual([5]);
    expect(await scanMatches(blob, { ...start, filters: { eventId: '0', exception: 'without' } }, adapter)).toEqual([6]);
    expect(await scanMatches(blob, { ...start, text: 'not json' }, adapter)).toEqual([]);
  });

  it.each(['2147483648', '-2147483649', '1e3', '3.5', '+1', '123\n4'])('rejects invalid EventId %j', async (value) => {
    await expect(scanMatches(new Blob([line()]), { ...start, filters: { eventId: value } }, adapter))
      .rejects.toThrow('eventId');
  });

  it('shows native fields and decoded exception details without inventing timestamps', () => {
    const text = line({
      EventId: 0, LogLevel: 'Critical',
      Exception: 'System.Exception: primera\n   at Demo.Main()',
      State: { '{OriginalFormat}': 'Failed for {Id}' }, Scopes: [],
    });
    const view = inspectLogLine({ number: 39, text, related: false, truncated: false }, adapter);
    expect(view).toMatchObject({
      badge: { label: 'Critical', kind: 'level-crit' },
      fields: expect.arrayContaining([
        expect.objectContaining({ id: 'timestamp', value: undefined }),
        expect.objectContaining({ id: 'category', value: 'Demo.Checkout' }),
        expect.objectContaining({ id: 'eventId', value: 0 }),
        expect.objectContaining({ id: 'scopeCount', value: 0 }),
      ]),
      sections: [
        { id: 'exception', label: 'Excepción', text: 'System.Exception: primera\n   at Demo.Main()' },
        { id: 'template', label: 'Plantilla del mensaje', text: 'Failed for {Id}' },
      ],
    });
    expect(inspectLogLine({ number: 39, text: text.slice(0, 100), related: false, truncated: true }, adapter)).toBeNull();
  });

  it('finds an exception beyond the preview and retrieves its original line via the editor worker', async () => {
    const received: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { if (message.type !== 'progress') received.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const final = line({ EventId: 5020, Exception: 'System.InvalidOperationException\nLOGLENS_ASPNET_END' });
      const file = new File([
        (line({ LogLevel: 'Information', EventId: 1, Message: 'Petición recibida 🐦' }) + '\r\n').repeat(12_000), '\r\n',
        final,
      ], 'app.ndjson');
      await scope.onmessage!({ data: { type: 'open', file, problem: null, formatId: adapter.format } });
      expect(received.at(-1)).toMatchObject({ type: 'ready', lineCount: 12_002 });
      await scope.onmessage!({ data: {
        type: 'page', id: 1, offset: 0, focusLine: 12_002,
        query: { mode: 'all', text: 'LOGLENS_ASPNET_END',
          filters: { eventId: '5020', category: 'Demo.Checkout', exception: 'with' } },
      } });
      expect(received.at(-1)).toMatchObject({
        type: 'page', id: 1, page: { totalItems: 1, blocks: expect.arrayContaining([{
          kind: 'line', row: expect.objectContaining({ number: 12_002, truncated: false, text: final }),
        }]) },
      });
      await scope.onmessage!({ data: { type: 'context', id: 2, first: 12_001, count: 2 } });
      expect(received.at(-1)).toMatchObject({
        type: 'context', id: 2, lines: [{ number: 12_001, text: '' }, { number: 12_002, text: final }],
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
