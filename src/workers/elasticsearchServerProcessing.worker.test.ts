import { afterEach, expect, it, vi } from 'vitest';
import { elasticsearchLine } from '../core/logs/parsers/fixtures/elasticsearchServerFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { createElasticsearchErrorPeakRange } from '../core/logs/processing/tableTimeRange';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const sample = [
  elasticsearchLine(),
  elasticsearchLine({ 'log.level': 'ERROR', message: 'Synthetic storage failure', 'error.type': 'DemoException', 'error.stack_trace': 'stack\nframe', 'elasticsearch.node.name': 'node-b' }),
  '',
  elasticsearchLine({ 'log.level': 'WARN', message: 'ERROR occurred earlier, just a warning' }),
  elasticsearchLine({ 'log.level': 'FATAL', '@timestamp': '2026-01-02T03:04:07.999+01:00' }),
  elasticsearchLine({ 'event.dataset': 'elasticsearch.deprecation' }),
].join('\n');

afterEach(() => vi.unstubAllGlobals());

it.each(['demo_server.json','demo.log','demo.jsonl','demo.ndjson'])('processes %s through real streaming, physical indexes, UTC and report', async name => {
  const file = new File(['\uFEFF', sample.replaceAll('\n', '\r\n')], name);
  const lines: number[] = [];
  const result = await processLogFile(file, { chunkSizeBytes: 11, maxStoredEntries: 1 }, line => lines.push(line));
  expect(result).toMatchObject({ format: 'elasticsearch-server-json', parsedLines: 4, invalidLines: 1, totalNonEmptyLines: 5,
    levelCounts: { INFO: 1, ERROR: 1, WARN: 1, FATAL: 1 },
    elasticsearchServer: { events: 4, errors: 2, warnings: 1, exceptionEvents: 1 }, truncatedEntries: true });
  expect(lines).toEqual([1, 2, 4, 5]);
  expect(result.temporal?.totalDated).toBe(4);
  expect(result.temporal?.all.buckets.reduce((sum, bucket) => sum + bucket.counts.error, 0)).toBe(2);
  expect(result.elasticsearchServer?.latestErrors.map(error => error.line)).toEqual([5,2]);
  const adapter = getEditorAdapter(result.format);
  const query = { problem: null, text: '', filters: {} };
  expect(await scanMatches(file, { ...query, filters: { node: 'node-b', exceptionType: 'DemoException' } }, adapter)).toEqual([2]);
  expect(await scanMatches(file, { ...query, filters: { level: '@elasticsearch-errors' } }, adapter)).toEqual([2,5]);
  expect(await scanMatches(file, { ...query, text: 'frame' }, adapter)).toEqual([2]);
  const peakRange = createElasticsearchErrorPeakRange(Date.parse('2026-01-02T02:04:05Z'), Date.parse('2026-01-02T02:04:05Z'));
  expect(await scanMatches(file, { ...query, peakRange }, adapter)).toEqual([2]);
  const report = await collectReportData(file, result);
  expect(report.analysis).toMatchObject({ errorCount: 2, mainError: { line: 2 } });
  expect(report.details).toContainEqual({ label: 'Tipo de excepción Elasticsearch', value: 'DemoException' });
  expect(generateMarkdownReport(report)).toContain('Elasticsearch Server JSON');
});

it('does not silently classify a mixed source or arbitrary ECS as Elasticsearch', () => {
  const docker = JSON.stringify({ log: 'demo', stream: 'stdout', time: '2026-01-01T10:00:00Z' });
  expect(detectLogFormat(elasticsearchLine() + '\n' + docker).format).toBe('unknown');
  expect(detectLogFormat(elasticsearchLine({ 'event.dataset': 'custom.app' })).format).toBe('unknown');
});

it('runs the actual processing worker', async () => {
  vi.resetModules();
  const response = await new Promise<WorkerResponse>((resolve,reject) => {
    const scope = { onmessage: null as ((request: {data: WorkerRequest}) => void) | null,
      postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); } };
    vi.stubGlobal('self', scope);
    void import('./logProcessing.worker').then(() => scope.onmessage!({ data: {type: 'start', file: new File([sample], 'demo_server.json'), options: {} } }), reject);
  });
  expect(response).toMatchObject({ type: 'completed', result: { elasticsearchServer: { events: 4, errors: 2 } } });
});

it('keeps bounded previews and whole-file totals on 50,000 synthetic events', async () => {
  const count = 50_000;
  const rows = Array.from({ length: count }, (_, i) => elasticsearchLine({
    'elasticsearch.node.name': 'node-' + i, 'log.level': i % 10 === 0 ? 'ERROR' : 'INFO', message: 'Synthetic ' + i,
  }));
  const file = new File([rows.join('\n')], 'demo_server.json');
  const result = await processLogFile(file);
  expect(result).toMatchObject({ parsedLines: count, invalidLines: 0, truncatedEntries: true,
    elasticsearchServer: { events: count, errors: count/10, omitted: { node: count-500 } } });
  expect(result.entries).toHaveLength(25);
  expect(result.elasticsearchServer?.latestErrors).toHaveLength(10);
  expect(result.elasticsearchServer?.groups.node).toHaveLength(12);
  expect(await scanMatches(file, { problem: null, text: 'Synthetic 49999', filters: { node: 'node-49999' } }, getEditorAdapter(result.format))).toEqual([count]);
}, 20_000);
