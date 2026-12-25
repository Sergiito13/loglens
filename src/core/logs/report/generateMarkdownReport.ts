import type { ReportData } from './reportData';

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

export function generateMarkdownReport(data: ReportData): string {
  const { analysis, details, context } = data;
  const lines = [
    '# Informe de LogLens', '', '## Resumen', '',
    `- Archivo: ${text(data.filename)}`,
    `- Formato: ${text(data.format)}`,
    `- Rango temporal: ${text(analysis.first ?? 'Sin fecha')} → ${text(analysis.last ?? 'Sin fecha')}`,
    `- Líneas físicas: ${analysis.physicalLines}`,
    `- Errores reconocidos: ${analysis.errorCount}`, '',
    '| Nivel / estado | Registros |', '| --- | ---: |',
    ...Object.entries(analysis.levels).sort(([a],[b]) => a.localeCompare(b))
      .map(([level,count]) => `| ${text(level)} | ${count} |`),
  ];
  if (!Object.keys(analysis.levels).length) lines.push('| Sin registros | 0 |');
  lines.push('', 'El total de errores incluye los niveles críticos; HTTP 4xx/5xx son errores de respuesta. stderr y Warning no implican por sí mismos un error.');
  if (analysis.hasZonelessDates) lines.push('Las fechas sin zona horaria se muestran según el reloj del archivo, sin asumir la zona local. Si se combinan con fechas zonificadas, el orden y los intervalos no representan una cronología absoluta.');
  lines.push('', '## Error principal', '');
  if (analysis.rankingLimited) lines.push('Ranking no disponible: se alcanzó el límite de memoria o longitud de mensajes; los totales y picos siguen completos.');
  else if (!analysis.mainError) lines.push('No se han identificado errores.');
  else {
    const error = analysis.mainError;
    lines.push(
      `- Mensaje: ${text(error.message || '(sin mensaje)')}`,
      `- Nivel: ${text(error.level)}`,
      `- Apariciones exactas (nivel y mensaje): ${error.count}`,
      `- Primera fecha: ${text(error.first ?? 'Sin fecha')}`,
      `- Última fecha: ${text(error.last ?? 'Sin fecha')}`,
      `- Primera línea en el archivo: ${error.line}`,
      `- Última línea en el archivo: ${error.lastLine}`,
    );
  }
  lines.push('', '## Picos de errores', '');
  if (!analysis.peaks.length) lines.push('No hay errores con fecha para calcular picos.');
  else {
    lines.push(`Intervalos de ${analysis.peakStepMs / 3600000} h, ordenados por frecuencia (hasta 5).`, '',
      '| Inicio (incluido) | Fin (excluido) | Errores |', '| --- | --- | ---: |');
    for (const peak of analysis.peaks) lines.push(`| ${date(peak.start, analysis.hasZonelessDates)} | ${date(peak.start + analysis.peakStepMs, analysis.hasZonelessDates)} | ${peak.count} |`);
  }
  if (analysis.undatedErrors) lines.push('', `Errores sin fecha, excluidos de los picos: ${analysis.undatedErrors}.`);
  lines.push('', '## Contexto del error principal', '');
  if (!context.length) lines.push('No hay contexto disponible.');
  else {
    // A code block with four indentation spaces prevents log text closing a fence.
    for (const row of context) {
      const prefix = row.line === analysis.mainError?.line ? '>' : ' ';
      // eslint-disable-next-line no-control-regex -- retain printable original line only
      lines.push(`    ${prefix} ${row.line}: ${row.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '�')}${row.truncated ? ' [línea truncada]' : ''}`);
    }
  }
  if (details.length) {
    lines.push('', '## Información específica del formato', '');
    for (const detail of details) lines.push(`- ${text(detail.label)}: ${text(detail.value)}`);
  }
  lines.push('', '---', 'Generado localmente por LogLens. Revisa posibles datos sensibles antes de compartir.', '');
  return lines.join('\n');
}

