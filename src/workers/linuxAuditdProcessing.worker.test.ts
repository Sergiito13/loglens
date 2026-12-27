import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditSample } from '../core/logs/parsers/fixtures/linuxAuditdFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { collectReportData } from '../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../core/logs/report/generateMarkdownReport';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('Linux Auditd streaming import', () => {
  it.each(['audit.log','audit.log.1','audit.txt'])('processes %s through exact physical records', async name => {
    expect(acceptsLogFilename(name)).toBe(true);
    const file = new File(['\uFEFF', auditSample.replaceAll('\n', '\r\n')], name);
    const valid: number[] = [];
    const result = await processLogFile(file, { chunkSizeBytes: 7, maxStoredEntries: 1 }, line => valid.push(line));
    expect(result).toMatchObject({ format: 'linux-auditd', parsedLines: 6, invalidLines: 1, totalNonEmptyLines: 7,
      truncatedEntries: true, levelCounts: { 'Sin nivel': 6 },
      linuxAuditd: { records: 6, groupedEvents: 4, ungroupedRecords: 0, recordsWithoutHost: 2,
        outcomes: { success: 2, failure: 1, unknown: 1, mixed: 0 } } });
    expect(valid).toEqual([1, 2, 4, 6, 7, 8]);
    expect(result.temporal?.totalDated).toBe(6);
    expect(result.reportAnalysis).toMatchObject({ physicalLines: 8, errorCount: 0, mainError: null });
    const adapter = getEditorAdapter(result.format);
    const query = { problem: null, text: '', filters: {} };
    expect(await scanMatches(file, { ...query, filters: { auditEvent: '["lab-a","1700000000.123:42"]' } }, adapter)).toEqual([1, 4, 6]);
    expect(await scanMatches(file, { ...query, filters: { auditType: 'SYSCALL', auditHost: 'lab-b' } }, adapter)).toEqual([2]);
    expect(await scanMatches(file, { ...query, filters: { auditOutcome: 'failure' } }, adapter)).toEqual([1]);
    expect(await scanMatches(file, { ...query, text: 'synthetic.txt' }, adapter)).toEqual([4]);
    const report = await collectReportData(file, result);
    expect(report.details).toContainEqual({ label: 'Eventos agrupados con fallo explícito (no severidad)', value: 1 });
    expect(generateMarkdownReport(report)).toContain('Linux Auditd');
  });
  it('uses the real processing worker', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve,reject) => {
      const scope = { onmessage: null as ((request: {data: WorkerRequest}) => void) | null, postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); } };
      vi.stubGlobal('self',scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({data: {type:'start',file:new File([auditSample],'audit.log'),options:{}}}),reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { linuxAuditd: { groupedEvents: 4, records: 6 } } });
  });
  it('handles 50,000 interleaved synthetic records with bounded preview and exact event keys', async () => {
    const count = 25_000;
    const rows = [
      ...Array.from({ length: count }, (_, i) => `node=lab-a type=SYSCALL msg=audit(1700000000.123:${i}): success=${i % 10 === 0 ? 'no' : 'yes'}`),
      ...Array.from({ length: count }, (_, i) => `node=lab-a type=PATH msg=audit(1700000000.123:${i}): item=0`),
    ];
    const file = new File([rows.join('\n')], 'audit.log');
    const result = await processLogFile(file);
    expect(result).toMatchObject({ parsedLines: 2 * count, invalidLines: 0, truncatedEntries: true,
      linuxAuditd: { records: 2 * count, groupedEvents: count, ungroupedRecords: 0, outcomes: { success: 22500, failure: 2500, mixed: 0, unknown: 0 } } });
    expect(result.entries).toHaveLength(25);
    expect(result.linuxAuditd?.latestEvents).toHaveLength(12);
    expect(await scanMatches(file, {problem:null,text:'',filters:{auditEvent:'["lab-a","1700000000.123:24999"]'}}, getEditorAdapter(result.format))).toEqual([count, 2*count]);
  }, 20_000);
});
