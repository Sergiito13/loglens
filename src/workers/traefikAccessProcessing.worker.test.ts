import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { traefikRow } from '../core/logs/parsers/fixtures/traefikAccessFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const input = [
  traefikRow({ OriginStatus: 503, DownstreamStatus: 502, RetryAttempts: 2 }),
  traefikRow({ OriginStatus: 0, DownstreamStatus: 302 }),
  '',
  traefikRow({ OriginStatus: undefined, Duration: 19_500_000 }),
  '{malformed}',
].join('\r\n');
afterEach(() => vi.unstubAllGlobals());

describe('Traefik access import', () => {
  it('distinguishes native NDJSON from app logs and mixes of known formats', () => {
    expect(detectLogFormat('\uFEFF' + input).format).toBe('traefik-access');
    expect(detectLogFormat('{"level":"debug","message":"starting Traefik"}').format).toBe('unknown');
    const apache = '127.0.0.1 - - [10/Oct/2000:13:55:36 -0700] "GET / HTTP/1.1" 200 2326';
    expect(detectLogFormat(traefikRow() + '\n' + apache).format).toBe('unknown');
  });

  it.each(['access.log', 'access.txt', 'access.jsonl', 'access.ndjson'])('streams %s with bounded preview', async (name) => {
    const source = new File(['\uFEFF', input], name);
    const result = await processLogFile(source, { maxStoredEntries: 1, chunkSizeBytes: 11 });
    expect(result).toMatchObject({
      format: 'traefik-access', parsedLines: 3, invalidLines: 1, truncatedEntries: true,
      traefikAccess: {
        requests: 3, client5xx: 1, proxyOutcome5xx: 1, noProxyReported: 1, missingOrigin: 1, retriedRequests: 1,
        routes: [{ name: 'GET /demo', line: 1, failures: 1 }],
        services: [{ name: 'api@docker', p95MsUpperBound: 19.5, samples: 3 }],
      },
    });
    expect(result.entries).toHaveLength(1);
    expect(result.issues[0]?.lineNumber).toBe(5);
  });

  it('passes Traefik results through the production worker', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const scope = {
        onmessage: null as ((request: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', scope);
      void import('./logProcessing.worker').then(() => scope.onmessage!({
        data: { type: 'start', file: new File([input], 'access.ndjson'), options: {} },
      }), reject);
    });
    expect(response).toMatchObject({ type: 'completed', result: { format: 'traefik-access', traefikAccess: { requests: 3 } } });
  });
});
