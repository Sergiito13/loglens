import { afterEach, describe, expect, it, vi } from 'vitest';
import { redisRows } from '../core/logs/parsers/fixtures/redisServerFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('Redis Server import', () => {
  it('uses the real file processing worker and shared report without promoting warnings to errors', async () => {
    vi.resetModules();
    const file = new File([redisRows.join('\n')], 'redis.log');
    expect(acceptsLogFilename(file.name)).toBe(true);
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const scope = {
        onmessage: null as ((request: {data: WorkerRequest}) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({ data: { type: 'start', file, options: {} } }), reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { format: 'redis-server', redisServer: { events: 5 }, reportAnalysis: { errorCount: 0 } } });
    const result = await processLogFile(file);
    const markdown = generateMarkdownReport(await collectReportData(file, result));
    expect(markdown).toContain('Avisos Redis: 1');
    expect(markdown).toContain('Errores reconocidos: 0');
    expect(markdown).toContain('WARNING | 1 |');
    expect(markdown).toContain('reloj del archivo');
  });

  it('handles 50,000 synthetic records with bounded previews and exact last PID navigation', async () => {
    const count = 50_000;
    const rows = Array.from({ length: count }, (_, i) =>
      String(i + 1) + ':M 25 Dec 2026 10:00:00.012 ' + (i % 2 ? '#' : '*') + ' Synthetic message');
    const file = new File([rows.join('\n')], 'redis.log');
    const result = await processLogFile(file);
    expect(result).toMatchObject({ parsedLines: count, invalidLines: 0, truncatedEntries: true,
      redisServer: { events: count, levels: { WARNING: 25000, NOTICE: 25000 }, omittedProcesses: count - 500 } });
    expect(result.entries).toHaveLength(25);
    expect(result.redisServer?.latestWarnings).toHaveLength(10);
    expect(result.redisServer?.latestWarnings[0]?.line).toBe(count);
    expect(await scanMatches(file, { problem: null, text: '', filters: { pid: String(count) } }, getEditorAdapter(result.format))).toEqual([count]);
  }, 20_000);
});
