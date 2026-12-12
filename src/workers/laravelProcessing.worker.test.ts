import { expect, it, vi } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

const info = '[2026-12-11 08:15:32] production.INFO: Healthy';
const exception = '[2026-12-11 08:15:33] production.ERROR: Failed {"exception":"[object] (Illuminate\\Database\\QueryException(code: HY000): Database unavailable at /srv/shop/app/Service.php:22)';
const frame = '#0 /srv/shop/app/Service.php(22): run()';

it('counts Laravel events beyond line 10,000 in the same worker without retaining the file', async () => {
  const request: WorkerRequest = {
    type: 'start',
    file: new Blob([Array<string>(12_000).fill(info).join('\n'), '\nnoise\n', exception, '\n[stacktrace]\n', frame]),
    options: { enableLaravel: true, chunkSizeBytes: 2048 },
  };
  vi.resetModules();
  try {
    let finish!: (value: WorkerResponse) => void;
    const final = new Promise<WorkerResponse>((resolve) => { finish = resolve; });
    const scope = {
      onmessage: undefined as ((event: { data: WorkerRequest }) => void) | undefined,
      postMessage(response: WorkerResponse) {
        if (response.type !== 'progress') finish(response);
      },
    };
    vi.stubGlobal('self', scope);
    await import('./logProcessing.worker');
    scope.onmessage!({ data: request });
    const response = await final;
    expect(response).toMatchObject({
      type: 'completed',
      result: {
        format: 'laravel', parsedLines: 12_003, invalidLines: 1, totalNonEmptyLines: 12_004,
        truncatedEntries: true, levelCounts: { INFO: 12_000, ERROR: 1 },
        laravel: {
          events: 12_001, eventsWithTrace: 1, eventsWithExceptionClass: 1,
          exceptionRanking: { omittedEvents: 0, groups: [{
            exceptionClass: 'Illuminate\\Database\\QueryException', location: { path: '/srv/shop/app/Service.php', line: 22 },
            count: 1, levelCounts: { ERROR: 1 },
          }] },
        },
        issues: [{ lineNumber: 12_001 }],
      },
    });
    if (response.type !== 'completed') throw new Error('Expected completed import');
    expect(response.result.entries).toHaveLength(25);
    expect(response.result.entries.every((e) => e.level === 'INFO')).toBe(true);
    expect(response.result.nginxSeverity).toBeUndefined();
    expect(response.result.httpAccess).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});
