import { scanLines } from '../processing/scanLines';
import { sqlServerTextFile } from '../processing/sqlServerEncoding';
import { windowsXmlEditorFile } from '../processing/processWindowsEventXml';
import type { LogProcessingResult } from '../processing/types';
import { reportDetails, type ReportData } from './reportData';
import { ReportAggregator } from './reportAnalysis';

const CONTEXT_RADIUS = 2;
const MAX_CONTEXT_CHARS = 4096;

/** Read only the original neighbourhood, on demand, without retaining the source in the report. */
export async function collectReportData(file: File, result: LogProcessingResult, signal?: AbortSignal): Promise<ReportData> {
  if (!result.reportAnalysis && result.parsedLines > 0) throw new Error('No hay estadísticas de informe para este análisis.');
  const analysis = result.reportAnalysis ?? new ReportAggregator().result();
  const context: ReportData['context'] = [];
  if (analysis.mainError && result.format !== 'aws-cloudtrail' && result.format !== 'squid-access') {
    let source: Blob = file;
    if (result.format === 'sql-server-error') source = await sqlServerTextFile(file, signal);
    if (result.format === 'windows-event-xml') source = await windowsXmlEditorFile(file);
    const line = analysis.mainError.line;
    await scanLines(source, (raw, number) => {
      if (number >= line - CONTEXT_RADIUS && number <= line + CONTEXT_RADIUS) {
        context.push({ line: number, text: raw.slice(0, MAX_CONTEXT_CHARS), truncated: raw.length > MAX_CONTEXT_CHARS });
      }
      if (number >= line + CONTEXT_RADIUS) return false;
    }, { signal });
  }
  return {
    filename: file.name,
    format: result.detection.name ?? result.format,
    analysis,
    details: reportDetails(result),
    context,
  };
}

