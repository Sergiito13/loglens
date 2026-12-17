import { afterEach, describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const prefix = '[Thu Dec 17 10:11:12.123456 2026] [authz_core:error] [pid 42] [client 192.0.2.1:3123] ';
const lines = Array.from({ length: 60 }, (_, i) => prefix + 'AH01630: permisos ñ ' + i);
lines.splice(55, 0, 'not a log line');
lines[59] += 'X'.repeat(5000);
const contents = '\uFEFF' + lines.join('\r\n');
const file = new File([contents], 'error.log');

afterEach(() => vi.unstubAllGlobals());

describe('Apache error streaming import', () => {
  it('counts valid and damaged lines beyond preview, retaining exact line and byte anchors', async () => {
    const visit = vi.fn();
    const result = await processLogFile(file, { chunkSizeBytes: 37 }, visit);
    expect(result).toMatchObject({
      format: 'apache-error', totalNonEmptyLines: 61, parsedLines: 60, invalidLines: 1,
      truncatedEntries: true, temporal: undefined, levelCounts: { error: 60 },
      issues: [{ lineNumber: 56 }],
    });
    expect(result.entries).toHaveLength(25);
    expect(visit).toHaveBeenLastCalledWith(61, new TextEncoder().encode(contents.slice(0, contents.lastIndexOf('\r\n') + 2)).length, 'apache-error');
  });

  it('uses the real worker message handler and bounds long previews', async () => {
    vi.resetModules();
    const repeated = new File([Array(27).fill(prefix + 'AH01630: ' + 'x'.repeat(5500)).join('\n')], 'error.log');
    const result = await new Promise<WorkerResponse>((resolve, reject) => {
      const mock = {
        onmessage: null as ((e: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', mock);
      void import('./logProcessing.worker').then(() => mock.onmessage?.({ data: { type: 'start', file: repeated, options: {} } }), reject);
    });
    expect(result.type).toBe('completed');
    if (result.type !== 'completed') throw new Error('Apache import failed');
    expect(result.result.parsedLines).toBe(27);
    expect(result.result.entries).toHaveLength(25);
    expect(result.result.entries[0].raw).toHaveLength(4096);
    expect(result.result.entries[0].metadata.previewTruncated).toBe(true);
  });
});
