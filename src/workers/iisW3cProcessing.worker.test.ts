import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { iisSample } from '../core/logs/parsers/fixtures/iisW3cFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

afterEach(() => vi.unstubAllGlobals());

describe('IIS W3C import', () => {
  it('distinguishes IIS from other W3C software and mixed access formats', () => {
    expect(detectLogFormat('\uFEFF' + iisSample).format).toBe('iis-w3c');
    expect(detectLogFormat(iisSample.replace('Microsoft Internet Information Services 10.0', 'Other Server')).format).toBe('unknown');
    expect(detectLogFormat(iisSample + '\n192.0.2.1 - - [20/Dec/2026:00:00:00 +0000] "GET / HTTP/1.1" 200 3').format).toBe('unknown');
  });

  it.each(['u_ex261220.log', 'access.txt'])('streams %s across chunk and header boundaries', async name => {
    const file = new File(['\uFEFF', iisSample], name);
    const valid: Array<[number, number]> = [];
    const result = await processLogFile(file, { maxStoredEntries: 1, chunkSizeBytes: 11 },
      (line, byte) => valid.push([line, byte]));
    expect(result).toMatchObject({
      format: 'iis-w3c', parsedLines: 3, totalNonEmptyLines: 4, invalidLines: 1, truncatedEntries: true,
      iisW3c: { requests: 3, statusFamilies: { '2xx': 1, '4xx': 1, '5xx': 1 }, latencySamples: 2, p95Ms: 300,
        errorCodes: [{ status: 404, substatus: 3, count: 1 }, { status: 503, substatus: 2, count: 1 }],
        slowRoutes: [{ line: 7, path: '/café', p95Ms: 300 }, { line: 4, path: '/demo' }] },
    });
    expect(result.entries).toHaveLength(1);
    expect(result.issues[0]?.lineNumber).toBe(9);
    expect(valid.map(([line]) => line)).toEqual([4, 7, 8]);
    expect(await file.slice(valid[1][1], valid[2][1]).text()).toContain('/café');
  });

  it('runs through the actual worker entry point', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const scope = {
        onmessage: null as ((request: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({
        data: { type: 'start', file: new File([iisSample], 'iis.log'), options: {} },
      }), reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { format: 'iis-w3c', iisW3c: { requests: 3 } } });
  });
});
