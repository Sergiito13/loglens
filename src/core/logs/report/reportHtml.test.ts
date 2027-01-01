import { expect, it } from 'vitest';
import { ReportAggregator } from './reportAnalysis';
import { prepareHtmlReport, type HtmlReportSource } from './reportHtml';
import { processLogFile } from '../processing/processLogFile';
import { reportDetails } from './reportData';

function source(): HtmlReportSource {
  const analysis = { ...new ReportAggregator().result(), physicalLines: 99,
    levels: { error: 8, warn: 3 }, errorCount: 8, undatedErrors: 2,
    mainError: { message: 'token=privatestring at 192.0.2.1 / secret.log', level: 'error', count: 6, line: 2, lastLine: 30, first: '2026-12-30T12:15:00', last: '2026-12-30T13:15:00', metadata: { secret: 'raw-hidden' } },
    peaks: [{ start: Date.UTC(2026, 11, 30, 12), count: 6 }], hasZonelessDates: true };
  return { filename: 'secret.log', format: 'Test', analysis, details: [
    { label: 'Bytes exactos', value: '18446744073709551615' },
    { label: 'Ruta', value: '/status?token=othersecret' },
    { label: 'Ataque de marcado', value: '</script><img src="https://example.invalid" onerror="alert(1)">' },
  ] };
}

it('exports an independent UTF-8 report with summary, real aggregate charts, searchable tables, and no raw metadata', () => {
  const { html, filename } = prepareHtmlReport(source(), false);
  expect(filename).toBe('loglens-informe.html');
  expect(html).toContain('<!doctype html>');
  expect(html).toContain('secret.log');
  expect(html).toContain('18446744073709551615');
  expect(html).toContain('Picos de errores');
  expect(html).toContain('hasta 5');
  expect(html).toContain('2 errores sin fecha');
  expect(html).toContain('reloj del archivo');
  expect(html).toContain('2026-12-30T12:00:00');
  expect(html).not.toContain('2026-12-30T12:00:00.000Z');
  expect(html).toContain('<meter');
  expect(html).toContain('id="report-search"');
  expect(html).not.toContain('raw-hidden');
});

it('treats log values exclusively as text and authorizes only the fixed offline interaction script', async () => {
  const { html } = prepareHtmlReport(source(), false);
  expect(html).not.toContain('<img src=');
  expect(html).toContain('&lt;/script&gt;&lt;img');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)];
  expect(scripts).toHaveLength(1);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scripts[0][1]));
  const digest = btoa(String.fromCharCode(...new Uint8Array(bytes)));
  expect(html).toContain("script-src 'sha256-" + digest + "'");
  expect(html).toContain("default-src 'none'");
  expect(html).toContain("connect-src 'none'");
  expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=/u);
});

it('redacts before HTML encoding, omits source filename and metadata, and combines matching redacted levels', () => {
  const input = source();
  input.analysis.levels = { '192.0.2.1': 2, '192.0.2.2': 3 };
  const out = prepareHtmlReport(input, true);
  expect(out.filename).toBe('loglens-informe-redactado.html');
  expect(out.html).toContain('[REDACTED]');
  expect(out.html).toContain('[IP]');
  expect(out.html).toContain('no garantizan anonimato');
  expect(out.html).not.toMatch(/privatestring|othersecret|192\.0\.2\.[12]|secret\.log|raw-hidden/u);
  expect(out.counts.ip).toBe(3);
  expect(out.html).toContain('<td>[IP]</td><td>5</td>');
  expect(out.html).toContain('18446744073709551615');
});

it('retains explicit ranking limits, handles empty data, and refuses oversize output', () => {
  const input = source();
  input.analysis.rankingLimited = true;
  expect(prepareHtmlReport(input, false).html).not.toContain('privatestring');
  expect(prepareHtmlReport(input, false).html).toContain('Ranking no disponible');
  input.analysis = new ReportAggregator().result();
  input.details = [];
  expect(prepareHtmlReport(input, false).html).toContain('No se han identificado errores');
  input.details = [{ label: 'Large', value: 'x'.repeat(4 * 1024 * 1024 + 1) }];
  expect(() => prepareHtmlReport(input, false)).toThrow(RangeError);
});

it('keeps exact whole-file metrics even with a one-entry preview', async () => {
  const base = 'date=2026-03-01 time=14:30:01 tz="+0100" logid="0000000013" type="traffic" subtype="forward" level="notice" vd="root" srcip=192.0.2.3 dstip=2001:db8::5 proto=6 policyid=0 action="close" service="test" sentbyte=';
  const file = new File([base+'18446744073709551615\n'+base+'1'], 'synthetic.log');
  const result = await processLogFile(file, { maxStoredEntries: 1 });
  expect(result.entries).toHaveLength(1);
  const html = prepareHtmlReport({ filename: file.name, format: 'FortiOS', analysis: result.reportAnalysis!, details: reportDetails(result) }, false).html;
  expect(html).toContain('18446744073709551616');
});
