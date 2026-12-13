import { describe, expect, it, vi } from 'vitest';
import { processLogFile } from './processLogFile';
import { PAGE_SIZE } from './tableIndex';

const header = '2026-12-13T14:48:34.235Z';
const info = header + '  INFO 1122 --- [orders] [main] com.example.Orders : Petición recibida';
const warn = header + '  WARN 1122 --- [orders] [main] com.example.Orders : Reintento';
const error = header + ' ERROR 1122 --- [orders] [main] com.example.Orders : Falló';
const frame = '\tat app//com.example.OrderService.submit(OrderService.java:42) ~[orders.jar:1.0]';
const cause = 'Caused by: java.net.ConnectException: Conexión rechazada';

describe('Spring Boot streaming processing', () => {
  it.each([1, 23, 4096])('keeps multiline events and UTF-8 byte offsets with %s-byte chunks', async (chunkSizeBytes) => {
    const prefix = '\uFEFF' + info + '\r\n';
    const failure = [error, '', 'java.lang.IllegalStateException: Fallo', frame, cause, '\t... 2 common frames omitted'].join('\r\n');
    const beforeWarn = prefix + failure + '\r\nno es una traza\r\n';
    const file = new Blob([beforeWarn, warn]);
    const onValidLine = vi.fn();
    const onProgress = vi.fn();
    const result = await processLogFile(file, { chunkSizeBytes, onProgress }, onValidLine);

    expect(result).toMatchObject({
      format: 'spring-boot',
      totalNonEmptyLines: 8, parsedLines: 7, invalidLines: 1,
      levelCounts: { INFO: 1, ERROR: 1, WARN: 1 },
      springBoot: { events: 3, eventsWithTrace: 1, eventsWithExceptionClass: 1, truncatedTraceEvents: 0 },
      entries: [
        { lineNumber: 1, raw: info },
        { lineNumber: 2, raw: error, metadata: { endLineNumber: 7, exceptionClass: 'java.lang.IllegalStateException' } },
        { lineNumber: 9, raw: warn },
      ],
      issues: [{ lineNumber: 8, raw: 'no es una traza' }],
    });
    expect(result.entries[1].metadata.trace).toContain(cause);
    expect(onValidLine.mock.calls).toEqual([[1, 0], [2, new Blob([prefix]).size], [9, new Blob([beforeWarn]).size]]);
    expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({
      stage: 'completed', bytesRead: file.size, processedLines: 8, parsedLines: 7, invalidLines: 1,
    }));
  });

  it('caps the trace preview but preserves its end offset and exception metadata at EOF', async () => {
    const frames = Array<string>(1500).fill(frame);
    const result = await processLogFile(new Blob([[error, ...frames, cause, '\t... 2 more'].join('\n')]), {
      chunkSizeBytes: 127,
    });
    expect(result).toMatchObject({
      totalNonEmptyLines: 1503, parsedLines: 1503, invalidLines: 0, truncatedEntries: false,
      levelCounts: { ERROR: 1 }, springBoot: { events: 1, eventsWithTrace: 1, truncatedTraceEvents: 1 },
    });
    const metadata = result.entries[0].metadata;
    expect(metadata).toMatchObject({ endLineNumber: 1503, exceptionClass: 'java.net.ConnectException', traceTruncated: true });
    expect(String(metadata.trace).length).toBeLessThanOrEqual(32 * 1024);
    expect(metadata.trace).not.toContain(cause);
  });

  it('counts valid and invalid physical lines without retaining previews', async () => {
    const result = await processLogFile(new Blob([[info, warn, 'malformed', error, frame].join('\r')]), {
      maxStoredEntries: 0, maxStoredIssues: 0,
    });
    expect(result).toMatchObject({
      parsedLines: 4, invalidLines: 1, totalNonEmptyLines: 5, entries: [], issues: [],
      truncatedEntries: true, truncatedIssues: true, springBoot: { events: 3, eventsWithTrace: 1 },
    });
  });

  it('bounds displayed entries while finding the final error in a large file', async () => {
    const rows = 150_000;
    const prefix = (info + '\n').repeat(rows);
    const file = new Blob([prefix, error + '\n' + cause]);
    expect(file.size).toBeGreaterThan(10_000_000);
    let anchor: { line: number; byte: number } | undefined;
    const result = await processLogFile(file, {}, (line, byte) => {
      if (line > rows) anchor = { line, byte };
    });
    expect(result.entries).toHaveLength(PAGE_SIZE);
    expect(result).toMatchObject({
      springBoot: { events: rows + 1, eventsWithTrace: 1, eventsWithExceptionClass: 1 },
      levelCounts: { INFO: rows, ERROR: 1 },
      totalNonEmptyLines: rows + 2, parsedLines: rows + 2, invalidLines: 0, truncatedEntries: true,
    });
    expect(anchor).toEqual({ line: rows + 1, byte: new Blob([prefix]).size });
  });

  it('stops without reporting completion when cancelled during parsing', async () => {
    const controller = new AbortController();
    const stages: string[] = [];
    await expect(processLogFile(new Blob([(info + '\n').repeat(100)]), {
      signal: controller.signal,
      chunkSizeBytes: 10,
      onProgress(progress) {
        stages.push(progress.stage);
        if (progress.bytesRead > 0) controller.abort();
      },
    })).rejects.toMatchObject({ name: 'AbortError' });
    expect(stages).not.toContain('completed');
  });

  it('returns grouped Spring Boot results through the worker start/completed protocol', async () => {
    type Response = import('../../../workers/logProcessing.types').WorkerResponse;
    type Request = import('../../../workers/logProcessing.types').WorkerRequest;
    let resolveResult: (response: Response) => void = () => undefined;
    const finished = new Promise<Response>((resolve) => { resolveResult = resolve; });
    const worker = {
      onmessage: null as ((event: { data: Request }) => void) | null,
      postMessage(response: Response) {
        if (response.type !== 'progress') resolveResult(response);
      },
    };
    vi.stubGlobal('self', worker);
    try {
      await import('../../../workers/logProcessing.worker');
      expect(worker.onmessage).toBeTypeOf('function');
      worker.onmessage?.({ data: {
        type: 'start',
        file: new Blob([[info, error, frame, cause].join('\n')]),
        options: { chunkSizeBytes: 11 },
      } });
      expect(await finished).toMatchObject({
        type: 'completed',
        result: {
          format: 'spring-boot', parsedLines: 4, invalidLines: 0,
          levelCounts: { INFO: 1, ERROR: 1 },
          springBoot: { events: 2, eventsWithTrace: 1 },
          entries: [{ lineNumber: 1 }, { lineNumber: 2, metadata: { endLineNumber: 4 } }],
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
