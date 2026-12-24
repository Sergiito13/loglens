import { afterEach, describe, expect, it, vi } from 'vitest';
import { joomlaHeader, joomlaSample } from '../core/logs/parsers/fixtures/joomlaFixture';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('Joomla local file processing', () => {
  it('imports native PHP as text, reports exact line/byte boundaries and true priorities', async () => {
    const file = new File(['\uFEFF', joomlaSample], 'error.php');
    const valid: Array<[number, number]> = [];
    expect(acceptsLogFilename(file.name)).toBe(true);
    await expect(processLogFile(new File(['<?php echo 1;'], 'source.php'))).rejects.toThrow('Joomla');
    const result = await processLogFile(file, { maxStoredEntries: 1, chunkSizeBytes: 9 }, (line, byte) => valid.push([line, byte]));
    expect(result).toMatchObject({ format: 'joomla', parsedLines: 4, invalidLines: 1, totalNonEmptyLines: 5, truncatedEntries: true,
      joomla: { events: 4, errors: 2, warnings: 1, latestErrors: [{ line: 10, level: 'ALERT' }, { line: 7, level: 'ERROR' }] },
      temporal: { totalDated: 4 } });
    expect(valid.map(([line]) => line)).toEqual([6, 7, 9, 10]);
    expect(await file.slice(valid[1][1], valid[2][1]).text()).toContain('Synthetic failure');
  });

  it('processes through the actual worker entry point', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const scope = {
        onmessage: null as ((request: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({
        data: { type: 'start', file: new File([joomlaSample], 'error.php'), options: {} },
      }), reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { format: 'joomla', joomla: { errors: 2 } } });
  });

  it('processes and indexes 50,000 synthetic events with bounded previews and category cardinality', async () => {
    const count = 50_000;
    const rows = Array.from({ length: count }, (_, i) =>
      '2026-12-24T09:00:00Z\t' + (i % 2 ? 'ERROR' : 'INFO') + '\t-\tcategory-' + i + '\tSynthetic event');
    const file = new File([joomlaHeader, '\n', rows.join('\n')], 'large.php');
    const result = await processLogFile(file);
    expect(result).toMatchObject({ parsedLines: count, invalidLines: 0, truncatedEntries: true,
      joomla: { events: count, errors: count / 2, omittedCategories: count - 500 }, temporal: { totalDated: count } });
    expect(result.entries).toHaveLength(25);
    expect(result.joomla?.latestErrors).toHaveLength(10);
    expect(result.joomla?.categories).toHaveLength(12);
    expect(await scanMatches(file, { text: '', problem: null, filters: { category: 'category-49999' } }, getEditorAdapter('joomla'))).toEqual([count + 5]);
  }, 20_000);
});
