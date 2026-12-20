import { afterEach, describe, expect, it, vi } from 'vitest';
import { iisSample } from '../logs/parsers/fixtures/iisW3cFixture';
import { createHttp5xxPeakRange } from '../logs/processing/tableTimeRange';
import { getEditorAdapter } from './adapters/registry';
import { buildIisFieldsIndex } from './iisFieldsIndex';
import { scanMatches } from './relatedIndex';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('iis-w3c');
const file = new File(['\uFEFF', iisSample], 'iis.log');
const query = { problem: null, text: '', filters: {} };
afterEach(() => vi.unstubAllGlobals());

describe('IIS editor', () => {
  it('filters exact substatus and UTC peaks using each row’s schema', async () => {
    expect(await scanMatches(file, { ...query, filters: { iisCode: '404.3' } }, adapter, undefined, 7)).toEqual([4]);
    expect(await scanMatches(file, { ...query, filters: { iisCode: '404.0' } }, adapter)).toEqual([]);
    expect(await scanMatches(file, { ...query, text: 'do-not-export' }, adapter)).toEqual([]);
    const second = Date.parse('2026-12-20T00:00:01Z');
    expect(await scanMatches(file, { ...query, peakRange: createHttp5xxPeakRange(second, second) }, adapter)).toEqual([7]);
  });

  it('looks up schemas for arbitrary editor lines without borrowing old columns', async () => {
    const lookup = await buildIisFieldsIndex(new Blob([iisSample, '\n#Fields: unsupported\n503 bad']), 11);
    expect(lookup(1)).toBeNull();
    expect(lookup(4)?.get('sc-status')).toBe(5);
    expect(lookup(7)?.get('sc-status')).toBe(0);
    expect(lookup(11)).toBeNull();
  });

  it('returns the original row and structured inspector fields from the actual worker', async () => {
    vi.resetModules();
    const messages: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((request: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { messages.push(message); },
    };
    vi.stubGlobal('self', scope);
    await import('../../workers/logEditor.worker');
    await scope.onmessage!({ data: { type: 'open', file, formatId: adapter.format, problem: null } });
    await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, focusLine: 7,
      query: { mode: 'all', text: '', filters: { iisCode: '503.2' } } } });
    const page = messages.find(message => message.type === 'page');
    expect(page).toMatchObject({ page: { totalItems: 1 } });
    expect(page?.page.blocks).toContainEqual(expect.objectContaining({ kind: 'line', row: expect.objectContaining({
      number: 7, text: expect.stringContaining('/café'), inspection: expect.objectContaining({
        badge: { label: 'HTTP 503.2', kind: 'http-5xx' },
        fields: expect.arrayContaining([expect.objectContaining({ id: 'win32Status', value: 64 })]),
      }),
    }) }));
  });
});
