import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { caddyRow } from '../core/logs/parsers/fixtures/caddyAccessFixture';
import { traefikRow } from '../core/logs/parsers/fixtures/traefikAccessFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const input = [
  caddyRow({ status: 503, duration: .3 }),
  caddyRow({ status: 404, duration: undefined }),
  '',
  caddyRow({ status: 0, msg: 'NOP', duration: .01 }),
  '{malformed}',
].join('\r\n');
afterEach(() => vi.unstubAllGlobals());

describe('Caddy Access import', () => {
  it('distinguishes Caddy Access from Traefik and unrelated runtime logs', () => {
    expect(detectLogFormat('\uFEFF' + input).format).toBe('caddy-access');
    expect(detectLogFormat(caddyRow({ logger: 'http.log.error' })).format).toBe('unknown');
    expect(detectLogFormat(caddyRow() + '\n' + traefikRow()).format).toBe('unknown');
  });

  it.each(['access.log', 'access.txt', 'access.jsonl', 'access.ndjson'])('streams %s with bounded preview', async (name) => {
    const result = await processLogFile(new File(['\uFEFF', input], name), { maxStoredEntries: 1, chunkSizeBytes: 11 });
    expect(result).toMatchObject({
      format: 'caddy-access', parsedLines: 3, invalidLines: 1, truncatedEntries: true,
      caddyAccess: { requests: 3, loggedNop: 1, latencySamples: 2, p95Ms: 300,
        statusFamilies: { '2xx': 0, '4xx': 1, '5xx': 1 },
        slowRoutes: [{ host: 'app.example', path: '/health', line: 1, samples: 2, p95Ms: 300 }] },
    });
    expect(result.entries).toHaveLength(1);
    expect(result.issues[0]?.lineNumber).toBe(5);
  });

  it('passes Caddy results through the production worker', async () => {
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
    expect(response).toMatchObject({ type: 'completed', result: { format: 'caddy-access', caddyAccess: { requests: 3 } } });
  });
});
