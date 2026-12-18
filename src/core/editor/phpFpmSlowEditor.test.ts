import { afterEach, describe, expect, it, vi } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
import { buildLineIndex } from './lineIndex';
import { readLogTrace } from './laravelTrace';
import type { EditorRequest, EditorResponse } from './types';

const format = 'php-fpm-slow';
const adapter = getEditorAdapter(format);
const frame = '[0x00007f3100001000] execute() /demo/Query.php:41';
const header = (pool: string, id = 1) => '[18-Dec-2026 10:11:12] [pool ' + pool + '] pid ' + id;
const first = [header('www'), 'script_filename = /demo/index.php', frame];
const other = [header('jobs', 2), 'script_filename = /demo/job.php', '+++ dump failed'];
const later = '[0x00ab12cd] CanaryMarker() /demo/Runner.php:8';

afterEach(() => vi.unstubAllGlobals());

describe('PHP-FPM slowlog editor', () => {
  it('finds text beyond the preview but returns exactly one header per matching trace', async () => {
    const file = new Blob([[...first, ...Array(900).fill(frame), later, later, '', ...other, later].join('\r\n')]);
    const query = { problem: null, text: 'CANARYMARKER', filters: {} };
    expect(await scanMatches(file, query, adapter, undefined, 31)).toEqual([1]);
    expect(await scanMatches(file, { ...query, filters: { fpmPool: 'jobs' } }, adapter)).toEqual([]);
    expect(await scanMatches(file, { ...query, filters: { fpmScript: '/demo/index.php', fpmFunction: 'execute' } }, adapter)).toEqual([1]);
    expect(await scanMatches(file, { ...query, text: '', filters: { fpmDump: 'failed' } }, adapter)).toEqual([907]);
  });
  it('reads bounded original source ranges from a sparse checkpoint without absorbing the next block', async () => {
    const prefix = 'invalid line\n'.repeat(140);
    const file = new Blob([prefix, [...first, ...Array(830).fill(frame), later, ...other].join('\n')]);
    const idx = await buildLineIndex(file, undefined, 19);
    expect(await readLogTrace(file, idx, 140, format)).toBeNull();
    const trace = await readLogTrace(file, idx, 141, format);
    expect(trace).toMatchObject({ firstLine: 141, lastLine: 974, truncated: true });
    expect(trace?.text).toHaveLength(32768);
    expect(trace?.text).not.toContain('CanaryMarker');
    expect((await readLogTrace(file, idx, 975, format))?.text).toBe(other.join('\n'));
  });
  it('opens the selected trace and reports its source lines through the real worker protocol', async () => {
    const responses: EditorResponse[] = [];
    const scope = {
      onmessage: undefined as ((event: { data: EditorRequest }) => Promise<void>) | undefined,
      postMessage(response: EditorResponse) { responses.push(structuredClone(response)); },
    };
    vi.stubGlobal('self', scope);
    await import('../../workers/logEditor.worker');
    const file = new File([[...first, '', ...other].join('\n')], 'php-fpm.log.slow');
    await scope.onmessage!({ data: { type: 'open', file, formatId: format, problem: null } });
    await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, query: { mode: 'all', text: '', filters: { fpmPool: 'jobs' } } } });
    expect(responses.at(-1)).toMatchObject({ type: 'page', page: { totalItems: 1, blocks: expect.arrayContaining([expect.objectContaining({ row: expect.objectContaining({ number: 5 }) })]) } });
    await scope.onmessage!({ data: { type: 'trace', id: 2, line: 5 } });
    expect(responses.at(-1)).toMatchObject({ type: 'trace', id: 2, line: 5, trace: { firstLine: 5, lastLine: 7, text: other.join('\n') } });
  });
});
