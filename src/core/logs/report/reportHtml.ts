import { MAX_EXPORT_CHARS, redactText, isFail2banReportFormat, isOpenSshReportFormat, isPostfixReportFormat, type Counts } from '../../export/anonymize';
import type { ReportData } from './reportData';

export type HtmlReportSource = Omit<ReportData, 'context'>;
export type HtmlReportResult = { html: string; filename: string; counts: Counts };

const SCRIPT = String.raw`
(() => {
  'use strict';
  const search = document.getElementById('report-search');
  const status = document.getElementById('search-status');
  const rows = [...document.querySelectorAll('tbody tr[data-filter]')];
  const bars = [...document.querySelectorAll('button[data-bar]')];
  function filter() {
    const query = search.value.trim().toLocaleLowerCase('es');
    let shown = 0;
    for (const row of rows) {
      row.hidden = !row.textContent.toLocaleLowerCase('es').includes(query);
      if (!row.hidden) shown++;
    }
    for (const bar of bars) bar.hidden = !bar.textContent.toLocaleLowerCase('es').includes(query);
    status.textContent = shown + ' de ' + rows.length + ' filas visibles';
  }
  search.addEventListener('input', filter);
  document.getElementById('reset-search').addEventListener('click', () => { search.value = ''; filter(); search.focus(); });
  for (const bar of bars) bar.addEventListener('click', () => { search.value = bar.dataset.bar; filter(); });
  filter();
})();
`;
const SCRIPT_HASH = 'QSXb69o0WT9/ihkwds4kmLmFuE0UOdYGIimlakvRKPc=';
const STYLE = String.raw`
:root{color-scheme:dark;font:15px/1.5 system-ui,sans-serif;background:#090e28;color:#f6f7ff}*{box-sizing:border-box}body{margin:0}main{max-width:1120px;margin:auto;padding:28px 24px}header{border-bottom:1px solid #393662;padding:0 0 20px;margin-bottom:20px}h1{font-size:clamp(24px,4vw,36px);margin:4px 0}h2{font-size:19px;margin:0 0 12px}.eyebrow{letter-spacing:.13em;color:#c4a4fd;font-size:12px;font-weight:700}.hint{color:#afbed1;font-size:13px;margin:8px 0 16px}.notice{border-left:3px solid #fbbf24;padding:10px 12px;background:#282719}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:18px 0}.card,section{background:#101432;border:1px solid #393662;border-radius:12px;padding:18px;min-width:0}.card span{display:block;color:#a8b8cb;font-size:13px}.card strong{display:block;font-size:25px;overflow-wrap:anywhere}.meta{overflow-wrap:anywhere}.tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:20px 0}.tools label{font-weight:600}.tools input{flex:1;min-width:160px;padding:10px;color:inherit;background:#141837;border:1px solid #55477e;border-radius:7px}.tools button,.bar{font:inherit;color:inherit;background:#31264e;border:1px solid #55477e;border-radius:6px;padding:8px 12px;cursor:pointer}.tools button:focus-visible,.bar:focus-visible,input:focus-visible{outline:2px solid #c4a4fd;outline-offset:2px}section{margin:16px 0}table{width:100%;border-collapse:collapse;table-layout:auto}th,td{text-align:left;padding:9px 10px;border-bottom:1px solid #393662;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}th{color:#c4a4fd;font-size:13px}.table-wrap{overflow:auto}.bar{display:grid;grid-template-columns:minmax(90px,1fr) 2fr auto;align-items:center;gap:12px;width:100%;margin:6px 0;text-align:left}.bar span{overflow-wrap:anywhere}meter{width:100%;height:14px;accent-color:#c4a4fd}meter::-webkit-meter-optimum-value{background:#c4a4fd}meter::-moz-meter-bar{background:#c4a4fd}[hidden]{display:none!important}.count{font-variant-numeric:tabular-nums}footer{color:#a8b8cb;margin:20px 0;font-size:13px}@media(max-width:600px){main{padding:14px 10px}section{padding:12px}.bar{grid-template-columns:1fr 1fr auto;gap:6px}}@media print{:root{color-scheme:light;background:white;color:#111827}main{max-width:none;padding:0}.card,section,.bar{background:white;border-color:#aaa;color:#111827}.hint,.card span,footer,.eyebrow,th{color:#334155}.notice{background:#fff5cb}.tools{display:none}section{break-inside:avoid}tr[hidden]{display:table-row!important}.bar[hidden]{display:grid!important}}
`;

type Cell = string | number;

function escapeHtml(value: Cell): string {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function table(headings: string[], rows: Cell[][]): string {
  if (!rows.length) return '<p>Sin datos disponibles.</p>';
  return '<div class="table-wrap"><table><thead><tr>' + headings.map(value => '<th scope="col">' + escapeHtml(value) + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr data-filter>' + row.map(value => '<td>' + escapeHtml(value) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>';
}

function bars(rows: [string, number][]): string {
  const max = rows.reduce((value, [,count]) => Math.max(value, count), 1);
  // Numbers are controlled aggregates, not values from raw log text.
  return rows.map(([label,count]) => '<button class="bar" type="button" data-bar="' + escapeHtml(label) +
    '" title="Filtrar por este valor"><span>' + escapeHtml(label) + '</span><meter aria-label="Recuento" min="0" max="' +
    max + '" value="' + count + '">' + count + '</meter><strong class="count">' + count + '</strong></button>').join('');
}

function section(title: string, hint: string, content: string): string {
  return '<section><h2>' + escapeHtml(title) + '</h2><p class="hint">' + escapeHtml(hint) + '</p>' + content + '</section>';
}

/** Bounded report aggregates only. No raw context, hidden originals, remote assets, or log-derived script. */
export function prepareHtmlReport(source: HtmlReportSource, anonymous: boolean): HtmlReportResult {
  const counts = redactText('').counts;
  const { analysis } = source;
  let inputSize = 0;
  const scrub = (cell: Cell): Cell => {
    inputSize += String(cell).length;
    if (inputSize > MAX_EXPORT_CHARS) throw new RangeError('Informe supera el límite de exportación.');
    if (!anonymous || typeof cell !== 'string') return cell;
    const value = source.filename ? cell.replaceAll(source.filename, () => {
      counts.omitted++; return '[Archivo omitido]';
    }) : cell;
    return redactText(value, counts).text;
  };
  if (anonymous) counts.omitted++;
  const filename = anonymous ? 'Archivo omitido' : scrub(source.filename);
  const format = scrub(source.format);
  const first = scrub(analysis.first ?? 'Sin fecha'), last = scrub(analysis.last ?? 'Sin fecha');
  const levels = new Map<string, number>();
  for (const [label, count] of Object.entries(analysis.levels)) {
    const safe = String(scrub(label));
    levels.set(safe, (levels.get(safe) ?? 0) + count);
  }
  const levelRows = [...levels].sort(([a],[b]) => a.localeCompare(b));
  const error = analysis.mainError;
  const errorRows: Cell[][] = analysis.rankingLimited || !error ? [] : [
    ['Mensaje', anonymous && (isFail2banReportFormat(source.format) || isOpenSshReportFormat(source.format) || isPostfixReportFormat(source.format)) ? (counts.omitted++, '[Mensaje omitido]') : scrub(error.message || '(sin mensaje)')], ['Nivel', scrub(error.level)],
    ['Apariciones exactas', error.count], ['Primera fecha', scrub(error.first ?? 'Sin fecha')],
    ['Última fecha', scrub(error.last ?? 'Sin fecha')], ['Primera línea física', error.line], ['Última línea física', error.lastLine],
  ];
  const date = (n: number) => {
    const iso = new Date(n).toISOString();
    return analysis.hasZonelessDates ? iso.slice(0, 19) : iso;
  };
  const peaks: [string, string, number][] = analysis.peaks.slice(0,5).map(peak => [
    date(peak.start), date(peak.start + analysis.peakStepMs), peak.count,
  ]);
  const details = source.details.map(({ label,value }) => [scrub(label), scrub(value)]);
  const warning = anonymous ? 'Exportación redactada: las reglas no garantizan anonimato. Revisa antes de compartir.' :
    'Informe original: puede contener datos sensibles. Revisa antes de compartir.';
  const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src \'none\'; script-src \'sha256-' + SCRIPT_HASH +
    '\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Informe de LogLens</title><style>' + STYLE + '</style></head><body><main>' +
    '<header><div class="eyebrow">LOGLENS · ANÁLISIS LOCAL</div><h1>Informe interactivo</h1><p class="meta">Archivo: ' + escapeHtml(filename) +
    ' · Formato: ' + escapeHtml(format) + '</p><p class="meta">Rango temporal: ' + escapeHtml(first) + ' → ' + escapeHtml(last) + '</p></header>' +
    '<p class="notice">' + warning + '</p><div class="cards">' +
    [['Líneas físicas',analysis.physicalLines],['Errores reconocidos',analysis.errorCount],['Errores sin fecha',analysis.undatedErrors]].map(([label,count]) =>
      '<div class="card"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(count) + '</strong></div>').join('') + '</div>' +
    '<p class="hint">Totales del análisis completo, no registros individuales. HTTP 4xx/5xx son errores de respuesta; stderr y Warning no implican por sí mismos un error.</p>' +
    (analysis.hasZonelessDates ? '<p class="hint">Fechas sin zona: reloj del archivo, no cronología absoluta.</p>' : '') +
    '<div class="tools"><label for="report-search">Filtrar informe</label><input id="report-search" type="search" placeholder="Buscar nivel, mensaje o métrica…" autocomplete="off"><button type="button" id="reset-search">Limpiar</button><span id="search-status" role="status" aria-live="polite"></span></div>' +
    section('Niveles y estados', 'Pulsa una barra para filtrar. Recuentos agregados de todo el análisis.', bars(levelRows) + table(['Nivel / estado','Registros'], levelRows)) +
    section('Error principal', 'Solo el error principal del ranking exacto; sin contexto literal ni metadatos.',
      analysis.rankingLimited ? '<p>Ranking no disponible: límite de memoria o longitud de mensajes; los totales y picos siguen completos.</p>' :
      error ? table(['Campo','Valor'],errorRows) : '<p>No se han identificado errores.</p>') +
    section('Picos de errores', 'Intervalos de ' + analysis.peakStepMs / 3600000 + ' h, hasta 5 picos por frecuencia; ' +
      analysis.undatedErrors + ' errores sin fecha excluidos. No es una cronología completa.',
      bars(peaks.map(([start,,count]) => [start,count])) + table(['Inicio (incluido)','Fin (excluido)','Errores'],peaks)) +
    section('Indicadores del formato', 'Métricas disponibles del informe; los límites de agrupación se indican cuando están disponibles.', table(['Métrica','Valor'],details)) +
    '<footer>Generado localmente por LogLens. No contiene el archivo original. Las interacciones no requieren conexión a Internet.</footer></main><script>' + SCRIPT + '</script></body></html>';
  if (html.length > MAX_EXPORT_CHARS) throw new RangeError('Informe supera el límite de exportación.');
  return { html, filename: 'loglens-informe' + (anonymous ? '-redactado' : '') + '.html', counts };
}
