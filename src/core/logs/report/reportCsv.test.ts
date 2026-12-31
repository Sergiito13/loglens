import { expect, it } from 'vitest';
import { ReportAggregator } from './reportAnalysis';
import { processLogFile } from '../processing/processLogFile';
import { reportDetails } from './reportData';
import { availableCsvTables, encodeCsvCell, prepareReportCsv, type CsvReportSource } from './reportCsv';

function source(): CsvReportSource {
  const analysis = { ...new ReportAggregator().result(), physicalLines: 99,
    levels: { error: 8, warn: 3 }, errorCount: 8, undatedErrors: 2,
    mainError: { message: 'token=privatestring at 192.0.2.1 / secret.log', level: 'error', count: 6, line: 2, lastLine: 30, first: '2026-12-30T12:15:00', last: '2026-12-30T13:15:00', metadata: { secret: 'raw-hidden' } },
    peaks: [{ start: Date.UTC(2026,11,30,12), count: 6 }], hasZonelessDates: true };
  return { filename: 'secret.log', analysis, details: [
    { label: 'Bytes exactos', value: '18446744073709551615' },
    { label: 'Ruta', value: '/status?token=othersecret' },
    { label: 'Ranking', value: 'Parcial' },
    { label: 'Texto', value: 'café, "comillas"\r\nsegunda línea' },
  ] };
}

it('quotes RFC4180 cells, retains CRLF and Unicode, and neutralizes formula starters even after whitespace and controls', () => {
  expect(encodeCsvCell('café, "comillas"\r\nsegunda línea')).toBe('"café, ""comillas""\r\nsegunda línea"');
  for (const cell of ['=1+1', '+CMD', '-CMD', '@SUM(1)', '  \t=1', '\u0001@SUM(1)', '\uFEFF+1', '\n harmless', '＝1+1']) {
    expect(encodeCsvCell(cell).startsWith('"\'')).toBe(true);
  }
  expect(encodeCsvCell(-15)).toBe('"-15"');
  expect(encodeCsvCell('18446744073709551615')).toBe('"\'18446744073709551615"');
  expect(encodeCsvCell('00123456789012345678')).toBe('"\'00123456789012345678"');
});

it('exports only the selected real table, with a generic filename and explicit scope', () => {
  const result = prepareReportCsv(source(), 'details', false);
  expect(result.filename).toBe('loglens-informe-details.csv');
  expect(result.text.startsWith('\uFEFF')).toBe(true);
  expect(result.text).toContain('"Sección","Alcance","Métrica","Valor"');
  expect(result.text).toContain('"Bytes exactos","\'18446744073709551615"');
  expect(result.text).toContain('Parcial');
  expect(result.rows).toBe(4);
  expect(result.text).not.toContain('raw-hidden');
  expect(result.text).not.toContain('secret.log');
  expect(result.text).not.toContain('privatestring');
});

it('omits unavailable tables, never invents errors, and explains peak limits and timezone', () => {
  const input = source();
  expect(availableCsvTables(input).map(t => t.id)).toEqual(['levels','main-error','peaks','details']);
  const peaks = prepareReportCsv(input, 'peaks', false);
  expect(peaks.text).toContain('hasta 5');
  expect(peaks.text).toContain('2 errores sin fecha');
  expect(peaks.text).toContain('sin zona');
  expect(peaks.text).toContain('2026-12-30T12:00:00');
  expect(peaks.text).not.toContain('2026-12-30T12:00:00.000Z');
  input.analysis.rankingLimited = true;
  expect(availableCsvTables(input).map(t => t.id)).not.toContain('main-error');
  expect(() => prepareReportCsv(input, 'main-error', false)).toThrow();
  input.analysis = new ReportAggregator().result(); input.details=[];
  expect(availableCsvTables(input)).toEqual([]);
});

it('anonymous export redacts cells BEFORE CSV encoding, excludes metadata and filename, keeps digits and rules counts', () => {
  const input = source();
  const result = prepareReportCsv(input, 'main-error', true);
  expect(result.filename).toBe('loglens-informe-main-error-redactado.csv');
  expect(result.text).toContain('[REDACTED]');
  expect(result.text).toContain('[IP]');
  expect(result.text).toContain('[Archivo omitido]');
  expect(JSON.stringify(result)).not.toMatch(/privatestring|192\.0\.2\.1|secret\.log|raw-hidden/);
  expect(result.counts.ip).toBe(1);
  expect(result.counts.fields).toBe(1);
  const details = prepareReportCsv(input, 'details', true);
  expect(details.text).toContain("'18446744073709551615");
  expect(details.text).not.toContain('othersecret');
  expect(details.counts.query).toBe(1);
});

it('combines equivalent redacted level labels, and refuses oversize exports without silent truncation', () => {
  const input=source();
  input.analysis.levels={ '192.0.2.1': 2, '192.0.2.2': 3 };
  const result=prepareReportCsv(input,'levels',true);
  expect(result.rows).toBe(1);
  expect(result.text).toContain('"[IP]","5"');
  input.details=[{label:'large',value:'x'.repeat(4*1024*1024+1)}];
  expect(()=>prepareReportCsv(input,'details',false)).toThrow();
});


it('retains the exact aggregated FortiOS byte count from whole-file processing with a one-entry preview', async () => {
  const base = 'date=2026-03-01 time=14:30:01 tz="+0100" logid="0000000013" type="traffic" subtype="forward" level="notice" vd="root" srcip=192.0.2.3 dstip=2001:db8::5 proto=6 policyid=0 action="close" service="=1+1" sentbyte=';
  const file = new File([base+'18446744073709551615\n'+base+'1'], 'synthetic.log');
  const result = await processLogFile(file,{maxStoredEntries:1});
  expect(result.entries).toHaveLength(1);
  const csv = prepareReportCsv({filename:file.name, analysis:result.reportAnalysis!, details:reportDetails(result)}, 'details', false);
  expect(csv.text).toContain("'18446744073709551616");
  expect(csv.text).toContain("'=1+1");
});
