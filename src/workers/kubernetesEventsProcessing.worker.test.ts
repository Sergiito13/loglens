import fixture from '../core/logs/parsers/fixtures/kubernetes-events.json?raw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { MAX_KUBERNETES_EVENT_BYTES } from '../core/logs/parsers/kubernetesEvents.parser';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const file = new File([fixture], 'k8s-events.json');
afterEach(() => vi.unstubAllGlobals());

describe('Kubernetes Events import', () => {
  it('uses the real worker, separates repetitions and keeps source anchors', async () => {
    vi.resetModules();
    const response = await new Promise<WorkerResponse>((resolve, reject) => {
      const mock = {
        onmessage: null as ((request: { data: WorkerRequest }) => void) | null,
        postMessage(message: WorkerResponse) { if (message.type !== 'progress') resolve(message); },
      };
      vi.stubGlobal('self', mock);
      void import('./logProcessing.worker').then(() => mock.onmessage?.({ data: { type: 'start', file, options: {} } }), reject);
    });
    if (response.type !== 'completed') throw new Error(JSON.stringify(response));
    expect(response.result).toMatchObject({
      format: 'kubernetes-events', levelCounts: { Warning: 1, Normal: 1 },
      kubernetesEvents: { events: 2, warnings: 1, occurrences: 6, invalidItems: 1,
        reasons: [{ name: 'FailedScheduling', events: 1, occurrences: 5 }],
        namespaces: [{ name: 'demo', events: 1, occurrences: 5 }],
        resources: [{ name: 'demo · Pod/web', events: 1, occurrences: 5 }] },
    });
    expect(response.result.entries.map(({ lineNumber }) => lineNumber)).toEqual([6, 22]);
  });

  it('imports 50,000 compact events beyond the 64 KiB sample without clipping totals', async () => {
    const input = JSON.parse(fixture);
    const raw = JSON.stringify({ apiVersion: 'v1', items: Array(50_000).fill(input.items[0]), kind: 'List' });
    const blob = new File([raw], 'large.json');
    expect(blob.size).toBeLessThan(MAX_KUBERNETES_EVENT_BYTES);
    const result = await processLogFile(blob, { maxStoredEntries: 3 });
    expect(result.entries).toHaveLength(3);
    expect(result.truncatedEntries).toBe(true);
    expect(result.kubernetesEvents).toMatchObject({ events: 50_000, warnings: 50_000, occurrences: 250_000 });
    expect(result.kubernetesEvents?.rows.at(-1)?.line).toBe(1);
  });

  it('rejects oversized or malformed exports without changing PostgreSQL JSON behavior', async () => {
    const oversized = new File([fixture, ' '.repeat(MAX_KUBERNETES_EVENT_BYTES)], 'large.json');
    await expect(processLogFile(oversized)).rejects.toThrow('16 MiB');
    await expect(processLogFile(new File([fixture.slice(0, -5)], 'broken.json'))).rejects.toThrow('Kubernetes Events');
    const postgres = new File(['{"timestamp":"2026-12-19 00:01:00.000 UTC","error_severity":"ERROR","message":"test","state_code":"23505","session_id":"abc.123","line_num":1}'], 'pg.json');
    expect((await processLogFile(postgres)).format).toBe('postgresql-jsonlog');
  });
});
