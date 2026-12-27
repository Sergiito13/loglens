import { afterEach, describe, expect, it, vi } from 'vitest';
import { phpErrorRows } from '../core/logs/parsers/fixtures/phpErrorFixture';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('PHP Error Log worker and report', () => {
  it('imports via the worker, projects trace counts and original context into Markdown', async () => {
    vi.resetModules();
    const file = new File([phpErrorRows.join('\n')], 'php-error.log');
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const scope = {
        onmessage: null as ((request: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({
        data: { type: 'start', file, options: { maxStoredEntries: 1 } },
      }), reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { format: 'php-error',
      phpError: { events: 4, eventsWithTrace: 1, warnings: 1, errors: 1 }, truncatedEntries: true } });
    if (response.type !== 'completed') throw new Error('Expected completed response');
    const report = await collectReportData(file, response.result);
    expect(report.analysis).toMatchObject({ physicalLines: 8, errorCount: 1, hasZonelessDates: true,
      mainError: { line: 2, level: 'Fatal error', count: 1 } });
    expect(report.details).toContainEqual({ label: 'Eventos PHP con traza', value: 1 });
    expect(report.details).toContainEqual({ label: 'Línea de código fuente PHP', value: 45 });
    expect(report.details).toContainEqual({ label: 'Archivo PHP afectado', value: '/srv/demo/app.php' });
    expect(report.context).toEqual(expect.arrayContaining([expect.objectContaining({ line: 3, text: 'Stack trace:' })]));
    const markdown = generateMarkdownReport(report);
    expect(markdown).toContain('| Fatal error | 1 |');
    expect(markdown).toContain('> 2: [27-Dec-2026');
    expect(markdown).toContain('sin zona horaria');
  });
});
