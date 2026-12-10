import { compareNginxPeak } from '../core/logs/processing/nginxPeakComparison';
import type { CompareRequest, CompareResponse, TableRequest, TableResponse } from '../core/logs/processing/tableSession';
import type { LogProcessingResult } from '../core/logs/processing/types';
import {
  recordMatch,
  readPage,
  indexQuery,
  hasTableFilters,
  tableQueryKey,
  PAGE_SIZE,
  type Index,
} from '../core/logs/processing/nginxTableQuery';
import { processLogFile } from '../core/logs/processing/processLogFile';

import type { WorkerRequest, WorkerResponse } from './logProcessing.types';

/* ==========================================================
   LOGLENS — LOG PROCESSING WEB WORKER
========================================================== */

/**
 * Minimum interval between regular progress updates.
 *
 * Prevents excessive messages from being sent to
 * the main thread.
 */
const PROGRESS_INTERVAL_MS = 50;

/**
 * Each Worker instance processes one file.
 */
let started = false;

let source: Blob;
const base: Index = { total: 0, pages: [] };
let firstPage: LogProcessingResult['entries'] = [];
let cached: { key: string; index: Index } | undefined;
let current: { id: number; controller: AbortController } | undefined;

let comparison: { id: number; controller: AbortController } | undefined;

async function queryComparison({ id, window }: Extract<CompareRequest, { type: 'comparePeak' }>) {
  comparison?.controller.abort();
  const controller = new AbortController();
  comparison = { id, controller };
  try {
    const result = await compareNginxPeak(source, window, controller.signal);
    if (!controller.signal.aborted)
      self.postMessage({ type: 'comparison', id, result } satisfies CompareResponse);
  } catch {
    if (!controller.signal.aborted)
      self.postMessage({ type: 'comparison', id, error: 'No se pudo comparar el archivo.' } satisfies CompareResponse);
  } finally {
    if (comparison?.controller === controller) comparison = undefined;
  }
}

async function queryPage(request: Extract<TableRequest, { type: 'query' }>) {
  current?.controller.abort();
  const controller = new AbortController();
  current = { id: request.id, controller };
  const { query, page, id } = request;
  try {
    const filtered = hasTableFilters(query);
    let index = base;
    if (filtered) {
      const key = tableQueryKey(query);
      if (cached?.key !== key) {
        const found = await indexQuery(source, query, controller.signal);
        controller.signal.throwIfAborted();
        cached = { key, index: found };
      }
      index = cached.index;
    }
    const rows =
      !filtered && page === 0 && firstPage.length === Math.min(PAGE_SIZE, base.total)
        ? firstPage
        : await readPage(source, query, index, page, controller.signal);
    if (!controller.signal.aborted)
      self.postMessage({ type: 'page', id, rows, total: index.total } satisfies TableResponse);
  } catch (error) {
    if (!controller.signal.aborted)
      self.postMessage({
        type: 'page',
        id,
        error: error instanceof Error ? error.message : String(error),
      } satisfies TableResponse);
  }
}

/* ==========================================================
   MESSAGE SENDER
========================================================== */

/**
 * Send a typed message to the main thread.
 */
function sendMessage(message: WorkerResponse): void {
  self.postMessage(message);
}

/* ==========================================================
   PROCESSING ENGINE
========================================================== */

/**
 * Execute log processing inside the Web Worker.
 */
async function runProcessing(request: WorkerRequest): Promise<void> {
  let lastProgressTime = -Infinity;

  try {
    source = request.file;
    const result = await processLogFile(
      request.file,
      {
        ...request.options,

        onProgress(progress) {
          const now = performance.now();

          /*
           * Always report important processing stages.
           */
          const isImportantStage = progress.stage !== 'parsing';

          /*
           * Always report the final parsed chunk.
           */
          const isFinalChunk = progress.bytesRead === progress.totalBytes;

          /*
           * Throttle regular progress messages.
           */
          const shouldReport =
            isImportantStage || isFinalChunk || now - lastProgressTime >= PROGRESS_INTERVAL_MS;

          if (!shouldReport) {
            return;
          }

          lastProgressTime = now;

          sendMessage({
            type: 'progress',
            progress,
          });
        },
      },
      (line, byte) => recordMatch(base, line, byte),
    );
    firstPage = result.entries.slice(0, PAGE_SIZE);

    /* ------------------------------------------------------
       PROCESSING COMPLETED
    ------------------------------------------------------ */

    sendMessage({
      type: 'completed',
      result,
    });
  } catch (error: unknown) {
    /* ------------------------------------------------------
       PROCESSING FAILED
    ------------------------------------------------------ */

    const name = error instanceof Error ? error.name : 'Error';

    const message =
      error instanceof Error ? error.message : 'Error desconocido durante el procesamiento.';

    sendMessage({
      type: 'error',

      error: {
        name,
        message,
      },
    });
  }
}

/* ==========================================================
   WORKER MESSAGE LISTENER
========================================================== */

/**
 * Receive processing requests from the main thread.
 */
self.onmessage = (event: MessageEvent<WorkerRequest | TableRequest | CompareRequest>): void => {
  const message = event.data;

  /*
   * Prevent multiple jobs from running
   * inside the same Worker instance.
   */
  if (message.type === 'comparePeak') {
    void queryComparison(message);
    return;
  }
  if (message.type === 'cancelComparison') {
    if (comparison?.id === message.id) comparison.controller.abort();
    return;
  }
  if (message.type === 'query') {
    void queryPage(message);
    return;
  }
  if (message.type === 'cancelQuery') {
    if (current?.id === message.id) current.controller.abort();
    return;
  }
  if (started) {
    return;
  }

  if (message.type === 'start') {
    started = true;

    void runProcessing(message);
  }
};
