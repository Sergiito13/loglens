import { describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import { scanMatches } from './relatedIndex';
import { buildLineIndex } from './lineIndex';
import { readLogTrace } from './laravelTrace';
import { phpErrorRows } from '../logs/parsers/fixtures/phpErrorFixture';
import { createPhpErrorPeakRange } from '../logs/processing/tableTimeRange';
import type { EditorRequest, EditorResponse } from './types';

const adapter = getEditorAdapter('php-error');
const query = { problem: null, text: '', filters: {} };
describe('native PHP diagnostic editor', () => {
  it('filters exact fields, finds frames by text and navigates to original event', async () => {
    const file = new Blob([phpErrorRows.join('\r\n')]);
    expect(await scanMatches(file, { ...query, filters: { phpFile: '/srv/demo/index.php' } }, adapter, undefined, 7)).toEqual([1, 7, 8]);
    expect(await scanMatches(file, { ...query, filters: { phpException: 'TypeError', phpLevel: 'Fatal error' }, text: 'run()' }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { ...query, filters: { phpFile: '/srv/demo/index' } }, adapter)).toEqual([]);
    const peak = createPhpErrorPeakRange(Date.parse('2026-12-27T09:12:13Z'), Date.parse('2026-12-27T09:12:13Z'));
    expect(await scanMatches(file, { ...query, peakRange: peak }, adapter)).toEqual([2]);
    const entry = inspectLogLine({ number: 2, text: phpErrorRows[1], related: false, truncated: false }, adapter);
    expect(entry?.badge).toEqual({ label: 'Fatal error', kind: 'level-error' });
    expect(entry?.fields).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sourceLine', value: 45 })]));
  });
  it('finds trace beyond preview, excludes orphan frames and bounds inspector trace', async () => {
    const file = new Blob([(phpErrorRows[0] + '\n').repeat(12_000), phpErrorRows[1], '\nStack trace:\n',
      ('#0 ' + 'x'.repeat(120) + '\n').repeat(300), '#301 exact-probe\n', '  thrown in /srv/demo/app.php on line 45\n',
      '#0 orphan-only']);
    const index = await buildLineIndex(file);
    expect(await scanMatches(file, { ...query, text: 'exact-probe' }, adapter)).toEqual([12_001]);
    expect(await scanMatches(file, { ...query, text: 'orphan-only' }, adapter)).toEqual([]);
    expect(await readLogTrace(file, index, 12_001, adapter.format)).toMatchObject({ firstLine: 12_002, lastLine: 12_304, truncated: true });
    expect(await readLogTrace(file, index, 12_002, adapter.format)).toBeNull();
  });
  it('opens the actual editor worker and retrieves physical trace', async () => {
    const messages: EditorResponse[] = [];
    const scope = {
      onmessage: null as ((event: { data: EditorRequest }) => Promise<void>) | null,
      postMessage(message: EditorResponse) { messages.push(message); },
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../../workers/logEditor.worker');
      const send = async (data: EditorRequest) => {
        if (!scope.onmessage) throw new Error('Editor worker did not initialize');
        await scope.onmessage({ data });
      };
      const n = 12_001;
      const file = new File([(phpErrorRows[0] + '\n').repeat(n - 1), phpErrorRows.slice(1,6).join('\n')], 'php-error.log');
      await send({ type: 'open', file, formatId: adapter.format, problem: null });
      expect(messages.at(-1)).toMatchObject({ type: 'ready', lineCount: n + 4 });
      await send({ type: 'page', id: 1, offset: 0, focusLine: n, query: { mode: 'all', text: 'run()', filters: { phpException: 'TypeError' } } });
      expect(messages.at(-1)).toMatchObject({ type: 'page', id: 1, page: { totalItems: 1,
        blocks: expect.arrayContaining([{ kind: 'line', row: expect.objectContaining({ number: n, text: phpErrorRows[1] }) }]) } });
      await send({ type: 'trace', id: 3, line: n });
      expect(messages.at(-1)).toEqual({ type: 'trace', id: 3, line: n, trace: { firstLine: n + 1,
        lastLine: n + 4, text: phpErrorRows.slice(2,6).join('\n'), truncated: false } });
    } finally { vi.unstubAllGlobals(); }
  });
});

