import type { ReportData } from './reportData';
import type { ReportAnalysis } from './reportAnalysis';
import { normalizeReportOptions, type ReportOptions } from './reportOptions';

/** Escape log-supplied values so they cannot become Markdown links, HTML or table syntax. */
function text(value: string | number): string {
  // eslint-disable-next-line no-control-regex -- do not carry control chars into exported Markdown
  return String(value).replace(/[\r\n\u0000-\u001f\u007f]+/gu, ' ')
    .replace(/[\\`*_[\]{}()#+!|<>~&@]/gu, '\\$&')
    .replace(/(https?|ftp):/giu, '$1\\:').replace(/\bwww\./giu, 'www\\.');
}
function date(value: number, zoneless: boolean): string {
  const iso = new Date(value).toISOString();
  return zoneless ? iso.slice(0, 19) : iso;
}

function appendLevels(lines: string[], analysis: ReportAnalysis) {
  lines.push('', '| Nivel / estado | Registros |', '| --- | ---: |',
    ...Object.entries(analysis.levels).sort(([a],[b]) => a.localeCompare(b))
      .map(([level,count]) => `| ${text(level)} | ${count} |`));
  if (!Object.keys(analysis.levels).length) lines.push('| Sin registros | 0 |');
}
function appendMainError(lines: string[], analysis: ReportAnalysis, brief: boolean) {
  lines.push('', '## Error principal', '');
  if (analysis.rankingLimited) lines.push('Ranking no disponible: se alcanzó el límite de memoria o longitud de mensajes; los totales y picos siguen completos.');
  else if (!analysis.mainError) lines.push('No se han identificado errores.');
  else {
    const error = analysis.mainError;
    if (!brief) lines.push(`- Mensaje: ${text(error.message || '(sin mensaje)')}`);
    lines.push(
      `- Nivel: ${text(error.level)}`,
      `- Apariciones exactas (nivel y mensaje): ${error.count}`,
      `- Primera fecha: ${text(error.first ?? 'Sin fecha')}`,
      `- Última fecha: ${text(error.last ?? 'Sin fecha')}`,
      `- Primera línea en el archivo: ${error.line}`,
      `- Última línea en el archivo: ${error.lastLine}`,
    );
    if (brief) lines.push('Consulta el informe técnico para ver el mensaje y el contexto completos.');
  }
}
function appendPeaks(lines: string[], analysis: ReportAnalysis, timeline: boolean) {
  lines.push('', timeline ? '## Cronología de intervalos observados' : '## Picos de errores', '');
  if (!analysis.peaks.length) lines.push('No hay errores con fecha para calcular picos.');
  else {
    if (timeline) {
      lines.push(`Intervalos de ${analysis.peakStepMs / 3600000} h, ordenados por fecha entre los hasta 5 picos de mayor frecuencia. No es una cronología completa de eventos; no indica secuencia causal.`);
      if (analysis.hasZonelessDates) lines.push('El orden es una referencia del reloj registrado, sin asumir zona horaria ni cronología absoluta.');
    } else lines.push(`Intervalos de ${analysis.peakStepMs / 3600000} h, ordenados por frecuencia (hasta 5).`);
    lines.push('', '| Inicio (incluido) | Fin (excluido) | Errores |', '| --- | --- | ---: |');
    const peaks = timeline ? [...analysis.peaks].sort((a,b)=>a.start-b.start) : analysis.peaks;
    for (const peak of peaks) lines.push(`| ${date(peak.start, analysis.hasZonelessDates)} | ${date(peak.start + analysis.peakStepMs, analysis.hasZonelessDates)} | ${peak.count} |`);
  }
  if (analysis.undatedErrors) lines.push('', `Errores sin fecha, excluidos de los picos: ${analysis.undatedErrors}.`);
}
function appendContext(lines: string[], data: ReportData) {
  const { analysis, context } = data;
  lines.push('', '## Contexto del error principal', '');
  if (!context.length) lines.push('No hay contexto disponible.');
  else {
    // A code block with four indentation spaces prevents log text closing a fence.
    for (const row of context) {
      const prefix = row.line === analysis.mainError?.line ? '>' : ' ';
      // eslint-disable-next-line no-control-regex -- retain printable original line only
      lines.push(`    ${prefix} ${row.line}: ${row.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '?')}${row.truncated ? ' [línea truncada]' : ''}`);
    }
  }
}
function appendDetails(lines: string[], data: ReportData, brief: boolean) {
  lines.push('', '## Información específica del formato', '');
  if (!data.details.length) {
    lines.push('Sin información específica disponible.');
    return;
  }
  const details = brief ? data.details.slice(0,4) : data.details;
  for (const detail of details) lines.push(`- ${text(detail.label)}: ${text(detail.value)}`);
  if (data.details.length > details.length) lines.push(`- ${data.details.length - details.length} indicadores adicionales en el informe técnico.`);
}

function appendPriorities(lines: string[], analysis: ReportAnalysis) {
  lines.push('', '## Prioridades de revisión', '', 'Orden propuesto de revisión basado en registros observados; no demuestra la causa ni asigna severidad nueva.');
  if (!analysis.errorCount) {
    lines.push('- No hay errores reconocidos. No demuestra ausencia de incidentes: revisa los estados e indicadores específicos del formato, sin reclasificar avisos como errores.');
  } else {
    lines.push(`- Revisar los ${analysis.errorCount} errores reconocidos.`);
    if (analysis.mainError) lines.push(`- Examinar las ${analysis.mainError.count} apariciones del error más frecuente; líneas físicas ${analysis.mainError.line} y ${analysis.mainError.lastLine} como referencias inicial y final.`);
    if (analysis.rankingLimited) lines.push('- Ranking incompleto: no se puede señalar un error predominante.');
    if (analysis.peaks.length) lines.push('- Contrastar los intervalos de mayor concentración con los registros originales, sin inferir causa.');
  }
  if (analysis.undatedErrors) lines.push(`- Revisar los ${analysis.undatedErrors} errores sin fecha; no están representados en los intervalos.`);
  if (analysis.hasZonelessDates) lines.push('- Confirmar la zona horaria del archivo antes de correlacionar con otros sistemas.');
  if (!analysis.first && !analysis.last) lines.push('- No hay fechas disponibles para correlacionar eventos.');
}

export function generateMarkdownReport(data: ReportData, options?: ReportOptions): string {
  const { analysis } = data;
  const { preset, sections } = normalizeReportOptions(options);
  const title = preset === 'executive' ? 'Informe ejecutivo de LogLens' : preset === 'incident' ? 'Informe de incidentes de LogLens' : 'Informe de LogLens';
  const lines = [
    '# ' + title, '', '## Resumen', '',
    `- Archivo: ${text(data.filename)}`,
    `- Formato: ${text(data.format)}`,
    `- Rango temporal: ${text(analysis.first ?? 'Sin fecha')} → ${text(analysis.last ?? 'Sin fecha')}`,
    `- Líneas físicas: ${analysis.physicalLines}`,
    `- Errores reconocidos: ${analysis.errorCount}`,
  ];
  if (sections.includes('levels')) appendLevels(lines,analysis);
  lines.push('', 'El total de errores incluye los niveles críticos; HTTP 4xx/5xx son errores de respuesta. stderr y Warning no implican por sí mismos un error.');
  if (analysis.hasZonelessDates) lines.push('Las fechas sin zona horaria se muestran según el reloj del archivo, sin asumir la zona local. Si se combinan con fechas zonificadas, el orden y los intervalos no representan una cronología absoluta.');
  if (sections.includes('mainError')) appendMainError(lines,analysis,preset==='executive');
  if (sections.includes('peaks')) appendPeaks(lines,analysis,false);
  if (sections.includes('timeline')) appendPeaks(lines,analysis,true);
  if (sections.includes('context')) appendContext(lines,data);
  if (sections.includes('details')) appendDetails(lines,data,preset==='executive');
  if (sections.includes('priorities')) appendPriorities(lines,analysis);
  lines.push('', '---', 'Generado localmente por LogLens. Revisa posibles datos sensibles antes de compartir.', '');
  return lines.join('\n');
}
