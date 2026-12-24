import { afterEach, describe, expect, it, vi } from 'vitest';
import { joomlaSample } from '../logs/parsers/fixtures/joomlaFixture';
import { getEditorAdapter } from './adapters/registry';
import { buildJoomlaFieldsIndex } from './iisFieldsIndex';
import { scanMatches } from './relatedIndex';
import { createJoomlaErrorPeakRange } from '../logs/processing/tableTimeRange';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('joomla');
const file = new File(['\uFEFF', joomlaSample], 'error.php');
const query = { problem: null, text: '', filters: {} };
afterEach(() => vi.unstubAllGlobals());

describe('Joomla editor', () => {
  it('supports exact category and priority, original messages and UTC error interval', async () => {
    expect(await scanMatches(file, { ...query, filters: { category: 'demo' } }, adapter, undefined, 7)).toEqual([6, 7]);
    expect(await scanMatches(file, { ...query, filters: { level: 'ERROR' } }, adapter)).toEqual([7]);
    expect(await scanMatches(file, { ...query, text: 'with tab' }, adapter)).toEqual([7]);
    expect(await scanMatches(file, { ...query, text: '192.0.2.10' }, adapter)).toEqual([6]);
    const stamp = Date.parse('2026-12-24T09:00:00Z');
    expect(await scanMatches(file, { ...query, peakRange: createJoomlaErrorPeakRange(stamp, stamp + 3000) }, adapter)).toEqual([7, 10]);
  });

  it('indexes dynamic headers without leaking prior columns', async () => {
    const lookup = await buildJoomlaFieldsIndex(new Blob([joomlaSample + '\n#Software: Foreign\nnot a record']), 7);
    expect(lookup(1)).toBeNull();
    expect(lookup(7)?.get('clientip')).toBe(2);
    expect(lookup(10)?.has('clientip')).toBe(false);
    expect(lookup(13)).toBeNull();
  });

  it('returns exact original row and structured fields from editor worker', async () => {
    vi.resetModules();
    const messages: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((request: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { messages.push(message); },
    };
    vi.stubGlobal('self', scope);
    await import('../../workers/logEditor.worker');
    await scope.onmessage!({ data: { type: 'open', file, formatId: adapter.format, problem: null } });
    await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, focusLine: 10,
      query: { mode: 'all', text: '', filters: { level: 'ALERT' } } } });
    const page = messages.find(message => message.type === 'page');
    expect(page).toMatchObject({ page: { totalItems: 1 } });
    expect(page?.page.blocks).toContainEqual(expect.objectContaining({ kind: 'line', row: expect.objectContaining({
      number: 10, text: expect.stringContaining('Synthetic alert'), inspection: expect.objectContaining({
        badge: { label: 'ALERT', kind: 'level-error' },
        fields: expect.arrayContaining([expect.objectContaining({ id: 'category', value: 'demo-case' })]),
      }),
    }) }));
  });
});
