import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalinaFixture } from '../core/logs/parsers/fixtures/tomcatCatalinaFixture';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('Catalina native worker and common report', () => {
  it('imports via the worker entrypoint and projects the original context into Markdown', async () => {
    vi.resetModules();
    const file = new File([catalinaFixture], 'catalina.out');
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
    expect(response).toMatchObject({ type: 'completed', result: { format: 'tomcat-catalina',
      tomcatCatalina: { events: 3, eventsWithTrace: 1 }, truncatedEntries: true } });
    if (response.type !== 'completed') throw new Error('Expected completed response');
    const report = await collectReportData(file, response.result);
    expect(report.analysis).toMatchObject({ physicalLines: 7, errorCount: 1, hasZonelessDates: true,
      mainError: { line: 2, level: 'SEVERE', count: 1 } });
    expect(report.details).toContainEqual({ label: 'Eventos Catalina con traza', value: 1 });
    expect(report.details).toContainEqual({ label: 'Clase de origen', value: 'org.apache.catalina.core.StandardWrapperValve' });
    expect(report.context).toEqual(expect.arrayContaining([ expect.objectContaining({ line: 3, text: expect.stringContaining('IllegalStateException') }) ]));
    const markdown = generateMarkdownReport(report);
    expect(markdown).toContain('| SEVERE | 1 |');
    expect(markdown).toContain('> 2: 13-Dec-2026');
    expect(markdown).toContain('sin zona horaria');
  });
});
