import { ReportAggregator } from '../report/reportAnalysis';
import { WindowsEventXmlAggregator } from '../analysis/windowsEventXmlSummary';
import { LogTimeAggregator } from '../aggregation/LogTimeAggregator';
import { readWindowsEventXml } from '../parsers/windowsEventXml.parser';
import { MAX_WINDOWS_XML_BYTES, xmlEncoding } from '../parsers/windowsEventXmlSyntax';
import type { LogEntry, LogParseIssue } from '../parsers/types';
import type { LogDetectionResult } from '../detection/types';
import { PAGE_SIZE } from './tableIndex';
import type { LogProcessingResult, ProcessLogFileOptions } from './types';

async function readXml(file: Blob, signal?: AbortSignal): Promise<string> {
  if (file.size > MAX_WINDOWS_XML_BYTES) throw new RangeError('El XML de eventos supera 32 MiB. Exporta un intervalo más pequeño.');
  signal?.throwIfAborted();
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  try { return new TextDecoder(xmlEncoding(bytes), { fatal: true }).decode(bytes); }
  catch { throw new Error('El XML no usa UTF-8 o UTF-16 válido con BOM.'); }
}

/** Generic editor indexes UTF-8 bytes. Convert UTF-16 only when needed; physical lines stay intact. */
export async function windowsXmlEditorFile(file: File): Promise<File> {
  const beginning = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (xmlEncoding(beginning) === 'utf-8') return file;
  return new File([await readXml(file)], file.name, { type: 'application/xml', lastModified: file.lastModified });
}

export async function processWindowsEventXml(file: Blob, detection: LogDetectionResult, options: ProcessLogFileOptions, maxEntries: number, maxIssues: number): Promise<LogProcessingResult> {
  const report = (stage: 'parsing' | 'completed', bytes: number, lines: number) => options.onProgress?.({
    stage, bytesRead: bytes, totalBytes: file.size, percent: stage === 'parsing' ? 0 : 100,
    processedLines: lines, parsedLines: lines, invalidLines: 0,
  });
  report('parsing', 0, 0);
  const input = await readXml(file, options.signal);
  const reportAggregator = new ReportAggregator();
  reportAggregator.observeLine(input.length ? (input.match(/\r\n|\r|\n/gu)?.length ?? 0) + (/\r$|\n$/u.test(input) ? 0 : 1) : 0);
  const summary = new WindowsEventXmlAggregator(), time = new LogTimeAggregator();
  const entries: LogEntry[] = [], issues: LogParseIssue[] = [];
  const levelCounts: Record<string, number> = Object.create(null);
  let invalidEvents = 0;
  const { nonEmptyLines } = readWindowsEventXml(input, entry => {
    options.signal?.throwIfAborted();
    reportAggregator.add(entry);
    summary.add(entry);
    levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
    if (entry.timestamp) time.add({ ...entry, timestamp: entry.timestamp.slice(0, 19),
      level: entry.level === 'CRITICAL' ? 'crit' : entry.level === 'ERROR' ? 'error' : entry.level === 'WARNING' ? 'warn' : 'other' });
    if (entries.length < Math.min(maxEntries, PAGE_SIZE)) entries.push(entry);
  }, issue => {
    options.signal?.throwIfAborted();
    invalidEvents++;
    if (issues.length < maxIssues) issues.push(issue);
  });
  const windowsEventXml = summary.finish(invalidEvents);
  report('completed', file.size, nonEmptyLines);
  return { reportAnalysis: reportAggregator.result(), detection, format: detection.format, entries, issues, levelCounts, temporal: time.result(), windowsEventXml,
    totalNonEmptyLines: nonEmptyLines, parsedLines: nonEmptyLines, invalidLines: 0,
    truncatedEntries: entries.length < windowsEventXml.events, truncatedIssues: issues.length < invalidEvents };
}
