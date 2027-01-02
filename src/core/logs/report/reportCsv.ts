import { MAX_EXPORT_CHARS, redactText, isFail2banReportFormat, isOpenSshReportFormat, isPostfixReportFormat, type Counts } from '../../export/anonymize';
import type { ReportData } from './reportData';

export type CsvReportSource = Pick<ReportData, 'filename' | 'analysis' | 'details'> & Partial<Pick<ReportData, 'format'>>;
export type CsvTableId = 'levels' | 'main-error' | 'peaks' | 'details';
export type CsvTableOption = { id: CsvTableId; title: string; scope: string };
export type CsvReportResult = { text: string; filename: string; rows: number; counts: Counts };

export function availableCsvTables({ analysis, details }: CsvReportSource): CsvTableOption[] {
  const options: CsvTableOption[] = [];
  if (Object.keys(analysis.levels).length) options.push({
    id: 'levels', title: 'Niveles y estados', scope: 'Recuentos del análisis completo, no registros individuales.',
  });
  if (analysis.mainError && !analysis.rankingLimited) options.push({
    id: 'main-error', title: 'Error principal', scope: 'Solo el error principal del ranking exacto; no es el ranking completo.',
  });
  if (analysis.peaks.length) options.push({
    id: 'peaks', title: 'Picos de errores',
    scope: 'Intervalos de ' + analysis.peakStepMs / 3600000 + ' h, hasta 5 picos; ' +
      analysis.undatedErrors + ' errores sin fecha excluidos.' +
      (analysis.hasZonelessDates ? ' Fechas sin zona: reloj del archivo, no cronología absoluta.' : ''),
  });
  if (details.length) options.push({
    id: 'details', title: 'Métricas del formato',
    scope: 'Métricas disponibles del informe; no es un ranking completo. Los límites de agrupación se indican cuando están disponibles en el informe.',
  });
  return options;
}

/** All cells quoted; prefix spreadsheet formula-like text and long digit identifiers with
 * an apostrophe. Numeric values remain numeric; decimal text never passes through Number(). */
export function encodeCsvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string') {
    // Includes Unicode whitespace, zero-width/control characters, and full-width formula starters.
    const risky = /^[\s\p{C}]*[=+\-@＝＋－＠]/u.test(text) || /^[\s\p{C}]*[\t\r\n]/u.test(text)
      || /^\d{16,}$/u.test(text) || /^0\d+$/u.test(text);
    if (risky) text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}

export function prepareReportCsv(source: CsvReportSource, tableId: CsvTableId, anonymous: boolean): CsvReportResult {
  const option = availableCsvTables(source).find(table => table.id === tableId);
  if (!option) throw new RangeError('Tabla no disponible.');
  const counts = redactText('').counts;
  if (anonymous) counts.omitted++; // Source filename is not included.
  const scrub = (cell: string | number) => {
    if (!anonymous || typeof cell !== 'string') return cell;
    const value = source.filename ? cell.replaceAll(source.filename, () => {
      counts.omitted++; return '[Archivo omitido]';
    }) : cell;
    return redactText(value, counts).text;
  };
  const { analysis } = source;
  let headings: string[], rows: (string | number)[][];
  if (tableId === 'levels') {
    headings = ['Nivel / estado', 'Registros'];
    const levels = new Map<string, number>();
    for (const [label, count] of Object.entries(analysis.levels)) {
      const safe = String(scrub(label));
      levels.set(safe, (levels.get(safe) ?? 0) + count);
    }
    rows = [...levels].sort(([a],[b]) => a.localeCompare(b));
  } else if (tableId === 'main-error') {
    headings = ['Mensaje', 'Nivel', 'Apariciones', 'Primera fecha', 'Última fecha', 'Primera línea', 'Última línea'];
    const error = analysis.mainError!;
    const message = anonymous && (isFail2banReportFormat(source.format) || isOpenSshReportFormat(source.format) || isPostfixReportFormat(source.format)) ? (counts.omitted++, '[Mensaje omitido]') : error.message;
    rows = [[message, error.level, error.count, error.first ?? 'Sin fecha', error.last ?? 'Sin fecha', error.line, error.lastLine]];
  } else if (tableId === 'peaks') {
    headings = ['Inicio (incluido)', 'Fin (excluido)', 'Errores'];
    const date = (n: number) => {
      const iso = new Date(n).toISOString();
      return analysis.hasZonelessDates ? iso.slice(0, 19) : iso;
    };
    rows = analysis.peaks.slice(0, 5).map(peak => [date(peak.start), date(peak.start + analysis.peakStepMs), peak.count]);
  } else {
    headings = ['Métrica', 'Valor'];
    rows = source.details.map(({ label, value }) => [label, value]);
  }

  // Scope is carried in every row, not just in the selection UI. No source context or filename.
  const chunks = ['\uFEFF' + ['Sección', 'Alcance', ...headings].map(encodeCsvCell).join(',') + '\r\n'];
  let size = chunks[0].length;
  for (const row of rows) {
    const cellValues = tableId === 'levels' ? row : row.map(scrub);
    const line = [option.title, option.scope, ...cellValues].map(encodeCsvCell).join(',') + '\r\n';
    size += line.length;
    if (size > MAX_EXPORT_CHARS) throw new RangeError('CSV supera el límite de exportación.');
    chunks.push(line);
  }
  return {
    text: chunks.join(''), rows: rows.length, counts,
    filename: 'loglens-informe-' + tableId + (anonymous ? '-redactado' : '') + '.csv',
  };
}
