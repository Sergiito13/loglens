import { afterEach, describe, expect, it, vi } from 'vitest';
import { haproxyRows } from '../core/logs/parsers/fixtures/haproxyHttpFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('HAProxy HTTP import', () => {
  it('uses the real processing worker, retains missing observations and reports HTTP status families', async () => {
    vi.resetModules();
    const noResponse = haproxyRows[2].replace('400 80', '000 80');
    const file = new File(['\uFEFF' + [...haproxyRows, noResponse].join('\r\n')], 'haproxy.log');
    expect(acceptsLogFilename(file.name)).toBe(true);
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const scope = {
        onmessage: null as ((request: {data: WorkerRequest}) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({ data: { type: 'start', file, options: {} } }), reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { format: 'haproxy-http', parsedLines: 5,
      haproxyHttp: { requests: 5, server5xx: 1, noResponse: 1, partialActive: 1 },
      reportAnalysis: { errorCount: 3, levels: { 'HTTP sin respuesta': 1 } },
    } });
    const result = await processLogFile(file);
    const markdown = generateMarkdownReport(await collectReportData(file, result));
    expect(markdown).toContain('HAProxy HTTP 5xx: 1');
    expect(markdown).toContain('HAProxy sin respuesta HTTP: 1');
    expect(markdown).toContain('Servidor HAProxy afectado: web/srv2');
    expect(markdown).toContain('Errores reconocidos: 3');
    expect(markdown).toContain('HTTP sin respuesta');
    expect(markdown).toContain('reloj del archivo');
  });

  it('handles 50,000 synthetic records with bounded preview and navigation beyond the preview', async () => {
    const count = 50_000;
    const rows = Array.from({ length: count }, (_, i) =>
      (i % 2 ? haproxyRows[1] : haproxyRows[0]).replace(/web\/srv[12]/u, 'web/srv' + i));
    const file = new File([rows.join('\n')], 'haproxy.log');
    const result = await processLogFile(file);
    expect(result).toMatchObject({ parsedLines: count, invalidLines: 0, truncatedEntries: true,
      haproxyHttp: { requests: count, client4xx: 0, server5xx: 25_000,
        omitted: { servers: count - 500 }, phases: { activeMs: { samples: count } } },
      reportAnalysis: { errorCount: 25_000 } });
    expect(result.entries).toHaveLength(25);
    expect(result.haproxyHttp?.servers).toHaveLength(12);
    expect(result.haproxyHttp?.latestFailures[0]?.line).toBe(count);
    expect(await scanMatches(file, { problem: null, text: '', filters: { haproxyServer: 'srv' + (count - 1), haproxyStatus: '503' } }, getEditorAdapter(result.format))).toEqual([count]);
  }, 20_000);
});
