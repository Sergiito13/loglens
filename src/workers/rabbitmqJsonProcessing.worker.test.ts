import { afterEach, describe, expect, it, vi } from 'vitest';
import { rabbitmqFixture, rabbitmqSample } from '../core/logs/parsers/fixtures/rabbitmqJsonFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { createRabbitmqErrorPeakRange } from '../core/logs/processing/tableTimeRange';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('RabbitMQ JSON processing', () => {
  it.each(['rabbit@localhost.log', 'rabbit@localhost.log.1', 'rabbitmq.json', 'rabbitmq.jsonl', 'rabbitmq.ndjson'])('processes %s through real streaming pipeline', async name => {
    expect(acceptsLogFilename(name)).toBe(true);
    const file = new File(['\uFEFF', rabbitmqSample.replaceAll('\n', '\r\n')], name);
    const valid: number[] = [];
    const result = await processLogFile(file, { chunkSizeBytes: 7, maxStoredEntries: 1 }, line => valid.push(line));
    expect(result).toMatchObject({ format: 'rabbitmq-json', parsedLines: 6, invalidLines: 1, totalNonEmptyLines: 7,
      truncatedEntries: true, levelCounts: { INFO: 2, ERROR: 1, WARNING: 1, CRITICAL: 1, NOTICE: 1 },
      rabbitmqJson: { events: 6, errors: 2, warnings: 1, connectionErrors: 1, channelErrors: 1, missingDomains: 1 } });
    expect(valid).toEqual([1, 2, 4, 5, 7, 8]);
    expect(result.rabbitmqJson?.latestErrors.map(item => item.line)).toEqual([5,2]);
    expect(result.temporal?.totalDated).toBe(6);
    expect(result.temporal?.all.buckets.reduce((sum,b) => sum + b.counts.error, 0)).toBe(2);
    const adapter = getEditorAdapter(result.format);
    const query = { problem: null, text: '', filters: {} };
    expect(await scanMatches(file, { ...query, filters: { rabbitDomain: 'rabbitmq.connection', rabbitLevel: '@rabbit-errors' } }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { ...query, filters: { rabbitPid: '<0.900.0>' } }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { ...query, text: 'start_it' }, adapter)).toEqual([7]);
    expect(await scanMatches(file, { ...query, peakRange: createRabbitmqErrorPeakRange(Date.parse('2024-10-04T07:40:00Z'),Date.parse('2024-10-04T07:40:00Z')) }, adapter)).toEqual([5]);
  });
  it('distinguishes from Docker JSON and rejects a mixed sample', () => {
    const docker = JSON.stringify({ log: 'sample', stream: 'stdout', time: '2024-10-04T07:40:00Z' });
    expect(detectLogFormat(docker).format).toBe('docker-json-file');
    expect(detectLogFormat(rabbitmqFixture() + '\n' + docker).format).toBe('unknown');
  });
  it('adds format details to the common report without inferring errors', async () => {
    const file = new File([rabbitmqSample], 'rabbitmq.log');
    const result = await processLogFile(file, { maxStoredEntries: 0 });
    const report = await collectReportData(file, result);
    expect(report.analysis).toMatchObject({ errorCount: 2, physicalLines: 8, mainError: { line: 2, message: 'Synthetic connection error' } });
    expect(report.details).toContainEqual({ label: 'Errores de conexión RabbitMQ (dominio explícito)', value: 1 });
    expect(report.details).toContainEqual({ label: 'PID Erlang', value: '<0.900.0>' });
    expect(generateMarkdownReport(report)).toContain('RabbitMQ / JSON log');
  });
  it('uses the real processing worker', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve,reject) => {
      const scope = { onmessage: null as ((request: {data: WorkerRequest}) => void) | null, postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); } };
      vi.stubGlobal('self',scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({data: {type:'start',file:new File([rabbitmqSample],'rabbitmq.log'),options:{}}}),reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { rabbitmqJson: { events: 6, errors: 2 } } });
  });
  it('bounds preview, groups and latest errors on 50,000 records, retaining navigability', async () => {
    const count = 50_000;
    const rows = Array.from({length: count}, (_,i) => rabbitmqFixture({ pid: '<0.' + i + '.0>', level: i%10 === 0 ? 'error' : 'info', msg: i%10 === 0 ? 'Synthetic error' : 'Synthetic ' + i }));
    const file = new File([rows.join('\n')], 'rabbitmq.log');
    const result = await processLogFile(file);
    expect(result).toMatchObject({ parsedLines: count, invalidLines: 0, truncatedEntries: true, rabbitmqJson: { events: count, errors: count/10, omittedProcesses: count-500 } });
    expect(result.entries).toHaveLength(25);
    expect(result.rabbitmqJson?.latestErrors).toHaveLength(10);
    expect(result.rabbitmqJson?.processes).toHaveLength(12);
    expect(await scanMatches(file,{problem:null,text:'Synthetic 49999',filters:{rabbitPid:'<0.49999.0>'}},getEditorAdapter(result.format))).toEqual([count]);
  }, 20_000);
});
