import { PHP_FPM_SLOW_FORMAT } from '../core/logs/parsers/phpFpmSlowSyntax';
import { APACHE_ERROR_FORMAT } from '../core/logs/parsers/apacheError.parser';
import { HTTP_ACCESS_FORMAT } from '../core/logs/parsers/httpAccess.parser';
import { MYSQL_SLOW_QUERY_FORMAT } from '../core/logs/parsers/mysqlSlowQuery.parser';
import {
  hasHttpAccessFilters, httpAccessQueryKey, indexHttpAccessQuery, readHttpAccessPage,
} from '../core/logs/processing/httpAccessTableQuery';
import { compareNginxPeak } from '../core/logs/processing/nginxPeakComparison';
import type { CompareRequest, CompareResponse, TableRequest, TableResponse } from '../core/logs/processing/tableSession';
import type { LogProcessingResult } from '../core/logs/processing/types';
import {
  readPage,
  indexQuery,
  hasTableFilters,
  tableQueryKey,
} from '../core/logs/processing/nginxTableQuery';
import { PAGE_SIZE, recordMatch, type Index } from '../core/logs/processing/tableIndex';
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
let format: string | undefined;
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
    if (format !== 'nginx-error') throw new Error('Expected Nginx Error log');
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

async function queryPage(request: Extract<TableRequest, { type: 'query' | 'queryAccess' }>) {
  current?.controller.abort();
  const controller = new AbortController();
  current = { id: request.id, controller };
  const { page, id } = request;
  try {
    if (!format || (request.type === 'queryAccess' ? format !== HTTP_ACCESS_FORMAT : format !== 'nginx-error'))
      throw new Error('La consulta no corresponde al formato de este archivo.');
    const filtered = request.type === 'queryAccess'
      ? hasHttpAccessFilters(request.query) : hasTableFilters(request.query);
    let index = base;
    if (filtered) {
      const key = request.type === 'queryAccess' ? httpAccessQueryKey(request.query) : tableQueryKey(request.query);
      if (cached?.key !== key) {
        const found = await (request.type === 'queryAccess'
          ? indexHttpAccessQuery(source, request.query, controller.signal)
          : indexQuery(source, request.query, controller.signal));
        controller.signal.throwIfAborted();
        cached = { key, index: found };
      }
      index = cached.index;
    }
    const rows =
      !filtered && page === 0 && firstPage.length === Math.min(PAGE_SIZE, base.total)
        ? firstPage
        : await (request.type === 'queryAccess'
          ? readHttpAccessPage(source, request.query, index, page, controller.signal)
          : readPage(source, request.query, index, page, controller.signal));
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
      (line, byte, entryFormat) => {
        if (entryFormat !== MYSQL_SLOW_QUERY_FORMAT && entryFormat !== APACHE_ERROR_FORMAT && entryFormat !== PHP_FPM_SLOW_FORMAT) recordMatch(base, line, byte);
      },
    );
    format = result.format;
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
  if (message.type === 'query' || message.type === 'queryAccess') {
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
