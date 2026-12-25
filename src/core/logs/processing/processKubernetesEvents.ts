import { ReportAggregator } from '../report/reportAnalysis';
import { createKubernetesEventsSummary } from '../analysis/kubernetesEventsSummary';
import { MAX_KUBERNETES_EVENT_BYTES, readKubernetesEventList } from '../parsers/kubernetesEvents.parser';
import { PAGE_SIZE } from './tableIndex';
import type { LogEntry, LogParseIssue } from '../parsers/types';
import type { LogDetectionResult } from '../detection/types';
import type { LogProcessingResult, ProcessLogFileOptions } from './types';

export async function processKubernetesEvents(
  file: Blob, detection: LogDetectionResult, options: ProcessLogFileOptions,
  maxEntries: number, maxIssues: number,
): Promise<LogProcessingResult> {
  if (file.size > MAX_KUBERNETES_EVENT_BYTES) throw new Error('El JSON de Kubernetes Events supera el límite de 16 MiB. Exporta un namespace o recurso concreto.');
  const report = (stage: 'parsing' | 'completed', bytes: number, lines: number) => options.onProgress?.({
    stage, bytesRead: bytes, totalBytes: file.size, percent: stage === 'parsing' ? 0 : 100,
    processedLines: lines, parsedLines: lines, invalidLines: 0,
  });
  options.signal?.throwIfAborted();
  report('parsing', 0, 0);
  const input = await file.text();
  options.signal?.throwIfAborted();

  const reportAggregator = new ReportAggregator();
  reportAggregator.observeLine(input.length ? (input.match(/\r\n|\r|\n/gu)?.length ?? 0) + (/\r$|\n$/u.test(input) ? 0 : 1) : 0);
  const summary = createKubernetesEventsSummary();
  const entries: LogEntry[] = [];
  const issues: LogParseIssue[] = [];
  const levelCounts: Record<string, number> = Object.create(null);
  let invalidItems = 0;
  const { nonEmptyLines } = readKubernetesEventList(input, (entry) => {
    reportAggregator.add(entry);
    summary.add(entry);
    levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
    if (entries.length < Math.min(maxEntries, PAGE_SIZE)) entries.push(entry);
  }, (issue) => {
    invalidItems++;
    if (issues.length < maxIssues) issues.push(issue);
  });
  const kubernetesEvents = summary.finish(invalidItems);
  report('completed', file.size, nonEmptyLines);
  return {
    reportAnalysis: reportAggregator.result(), detection, format: detection.format, entries, issues, levelCounts, kubernetesEvents,
    totalNonEmptyLines: nonEmptyLines, parsedLines: nonEmptyLines, invalidLines: 0,
    truncatedEntries: entries.length < kubernetesEvents.events, truncatedIssues: issues.length < invalidItems,
  };
}
