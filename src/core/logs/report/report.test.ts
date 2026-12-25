import { describe, expect, it } from 'vitest';
import { processLogFile } from '../processing/processLogFile';
import { collectReportData } from './collectReportData';
import { generateMarkdownReport } from './generateMarkdownReport';
import { ReportAggregator } from './reportAnalysis';
import type { LogEntry } from '../parsers/types';

const error = (date: string, message: string, level = 'error') => `2026/11/13 ${date} [${level}] 1234#0: *15 ${message}`;
async function analyze(name: string, content: string) {
  const file = new File([content], name);
  const result = await processLogFile(file, { maxStoredEntries: 1 });
  return { result, data: await collectReportData(file, result) };
}

describe('common Markdown report', () => {
  it('uses the entire normalized file, exact physical lines, first/last dates and contextual lines', async () => {
    const content = [
      error('08:15:00', 'first', 'warn'),
      '',
      error('08:17:00', 'connect failed'),
      error('08:16:00', 'connect failed'),
      error('09:15:00', 'connect failed'),
      error('09:17:00', 'other'),
    ].join('\r\n');
    const { result, data } = await analyze('synthetic.log', content);
    expect(result.entries).toHaveLength(1);
    expect(data.analysis).toMatchObject({ physicalLines: 6, errorCount: 4, levels: { warn: 1, error: 4 },
      mainError: { message: 'connect failed', count: 3, first: '2026-11-13T08:16:00', last: '2026-11-13T09:15:00', line: 3 } });
    expect(data.context.map(row => row.line)).toEqual([1, 2, 3, 4, 5]);
    expect(data.context[1].text).toBe('');
    expect(data.analysis.peaks.map(row => row.count)).toEqual([2, 2]);
    const md = generateMarkdownReport(data);
    expect(md).toContain('> 3: 2026/11/13 08:17:00');
    expect(md).toContain('| error | 4 |');
  });

  it('preserves no-error logs and does not infer a severity from stderr', async () => {
    const { data } = await analyze('docker.json', [
      JSON.stringify({ log: 'ALERT maybe', stream: 'stderr', time: '2026-11-13T08:17:00Z' }),
      JSON.stringify({ log: 'ok', stream: 'stdout', time: '2026-11-13T09:17:00Z' }),
    ].join('\n'));
    expect(data.analysis.errorCount).toBe(0);
    expect(data.analysis.levels).toEqual({ stderr: 1, stdout: 1 });
    expect(data.context).toEqual([]);
    expect(generateMarkdownReport(data)).toContain('No se han identificado errores.');
    expect(data.details.some(row => row.label.includes('stderr'))).toBe(true);
  });

  it('provides actual route data and distinguishes HTTP response classes', async () => {
    const req = (status: number) => `127.0.0.1 - - [13/Nov/2026:08:17:00 +0000] "GET /status HTTP/1.1" ${status} 15`;
    const { data } = await analyze('access.log', [req(200), req(500), req(500), req(404)].join('\n'));
    expect(data.analysis.levels).toEqual({ 'HTTP 2xx': 1, 'HTTP 5xx': 2, 'HTTP 4xx': 1 });
    expect(data.analysis.mainError).toMatchObject({ count: 2, level: 'HTTP 5xx', line: 2 });
    expect(data.details).toContainEqual({ label: 'Ruta HTTP más frecuente', value: '/status' });
  });

  it('includes the MySQL slow-query dashboard details without inventing errors', async () => {
    const content = [
      '# Time: 2026-12-17T10:00:31.123456+01:00',
      '# User@Host: app[app] @ localhost [::1]  Id:    42',
      '# Query_time: 1.234567  Lock_time: 0.000002 Rows_sent: 2  Rows_examined: 4242',
      'SET timestamp=1797498030;', 'SELECT 1;',
    ].join('\n');
    const { data } = await analyze('slow.log', content);
    expect(data.analysis.errorCount).toBe(0);
    expect(data.details).toContainEqual({ label: 'Tiempo máximo (µs)', value: 1234567 });
    expect(data.details).toContainEqual({ label: 'Línea de consulta más lenta', value: 1 });
  });

  it('supports Kubernetes typed empty exports and resource data', async () => {
    const content = (items: unknown[]) => JSON.stringify({ apiVersion: 'v1', kind: 'EventList', items }, null, 2);
    const empty = await analyze('events.json', content([]));
    expect(empty.data.analysis.levels).toEqual({});
    expect(generateMarkdownReport(empty.data)).toContain('Sin registros');
    const result = await analyze('events.json', content([{
      involvedObject: { kind: 'Pod', name: 'web', namespace: 'demo' },
      type: 'Warning', reason: 'FailedScheduling', message: 'No nodes disponibles',
      lastTimestamp: '2026-12-19T02:03:04+02:00', count: 4,
    }]));
    expect(result.data.analysis.errorCount).toBe(0);
    expect(result.data.details).toContainEqual({ label: 'Recurso con más eventos Warning', value: 'demo · Pod/web' });
  });

  it('generates a zero-line report and escapes untrusted Markdown or HTML', () => {
    const analysis = new ReportAggregator().result();
    const md = generateMarkdownReport({ filename: '<script> [link](https://example.test)', format: 'n/a', analysis, details: [], context: [] });
    expect(md).toContain('Líneas físicas: 0');
    expect(md).toContain('Sin registros');
    expect(md).not.toContain('<script>');
    expect(md).not.toContain('[link](https://example.test)');
  });

  it('keeps global counts and discloses a bounded ranking rather than guessing', () => {
    const aggregator = new ReportAggregator();
    const entry: LogEntry = { lineNumber: 1, format: 'nginx-error', timestamp: null, level: 'error', raw: '', message: '', metadata: {} };
    for (let i = 0; i < 4097; i++) aggregator.add({ ...entry, message: String(i) });
    expect(aggregator.result()).toMatchObject({ errorCount: 4097, undatedErrors: 4097, mainError: null, rankingLimited: true });
    const data = { filename: 'synthetic.log', format: 'Nginx', analysis: aggregator.result(), details: [], context: [] };
    expect(generateMarkdownReport(data)).toContain('Ranking no disponible');
  });
});

