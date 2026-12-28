import { ReportAggregator } from '../report/reportAnalysis';
import { createCloudTrailSummary } from '../analysis/cloudTrailSummary';
import { MAX_CLOUDTRAIL_BYTES, readCloudTrail } from '../parsers/cloudTrail.parser';
import { PAGE_SIZE } from './tableIndex';
import type { LogEntry, LogParseIssue } from '../parsers/types';
import type { LogDetectionResult } from '../detection/types';
import type { LogProcessingResult, ProcessLogFileOptions } from './types';

export async function processCloudTrail(
  file: Blob, detection: LogDetectionResult, options: ProcessLogFileOptions,
  maxEntries: number, maxIssues: number,
): Promise<LogProcessingResult> {
  if (file.size > MAX_CLOUDTRAIL_BYTES) throw new Error('El documento CloudTrail supera 16 MiB. Importa una exportación más pequeña.');
  const report = (stage: 'parsing' | 'completed', bytes: number, lines: number) => options.onProgress?.({
    stage, bytesRead: bytes, totalBytes: file.size, percent: stage === 'parsing' ? 0 : 100,
    processedLines: lines, parsedLines: lines, invalidLines: 0,
  });
  options.signal?.throwIfAborted();
  report('parsing', 0, 0);
  const input = await file.text();
  options.signal?.throwIfAborted();
  const reportAggregator = new ReportAggregator();
  // Count original physical lines, not Records. Content in the report is projected.
  let lineCount = 0;
  for (const _ of input.matchAll(/\r\n|\r|\n/g)) { void _; lineCount++; }
  reportAggregator.observeLine(input.length ? lineCount + Number(!/[\r\n]$/.test(input)) : 0);
  const summary = createCloudTrailSummary();
  const entries: LogEntry[] = [];
  const issues: LogParseIssue[] = [];
  const levelCounts: Record<string, number> = Object.create(null);
  let invalidItems = 0;
  const { nonEmptyLines } = readCloudTrail(input, (entry) => {
    const metadata = { ...entry.metadata };
    delete metadata.eventID;
    reportAggregator.add({ ...entry, metadata });
    summary.add(entry);
    levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
    if (entries.length < Math.min(maxEntries, PAGE_SIZE)) {
      // Preview omits the original identity, request, response and source IP; the editor reads the source locally.
      entries.push({ ...entry, metadata, raw: entry.message });
    }
  }, (issue) => {
    invalidItems++;
    if (issues.length < maxIssues) issues.push({ ...issue, raw: '' });
  });
  const cloudTrail = summary.finish(invalidItems);
  options.signal?.throwIfAborted();
  report('completed', file.size, nonEmptyLines);
  return {
    reportAnalysis: reportAggregator.result(), detection, format: detection.format, entries, issues, levelCounts, cloudTrail,
    totalNonEmptyLines: nonEmptyLines, parsedLines: nonEmptyLines, invalidLines: 0,
    truncatedEntries: entries.length < cloudTrail.events, truncatedIssues: issues.length < invalidItems,
  };
}

