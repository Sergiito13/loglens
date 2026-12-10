import type { TimelineErrorPeak } from '../aggregation/temporalView';
import { NGINX_PROBLEM_PATTERNS } from '../analysis/nginxProblemPatterns';
import { peakComparisonRanges, type PeakComparison } from './nginxPeakComparison';
import { formatTableTimeRange } from './tableTimeRange';

const number = new Intl.NumberFormat('es-ES');

export function formatNginxPeakSummary(
  peak: Pick<TimelineErrorPeak, 'start' | 'end' | 'count'>,
  comparison?: PeakComparison,
): string {
  const { current, previous } = peakComparisonRanges(peak);
  const date = current.from.slice(0, 10).split('-').reverse().join('/');
  const interval = formatTableTimeRange(current);
  const lines = [
    '**Nginx · Pico de errores**',
    `${current.from.slice(0, 10) === current.through.slice(0, 10) ? date + ' · ' : ''}${interval} · ${number.format(peak.count)} ${peak.count === 1 ? 'error' : 'errores'}`,
  ];

  // En el portapapeles solo van fechas, recuentos y nombres del catálogo,
  // nunca mensajes del archivo ni campos como IP, ruta o URL.
  if (!comparison?.covered || comparison.current.from !== current.from ||
      comparison.current.through !== current.through || !comparison.changes.length) {
    return lines.join('\n');
  }

  const rows = comparison.changes.flatMap(row => {
    const pattern = NGINX_PROBLEM_PATTERNS.find(item => item.id === row.id);
    return pattern
      ? [`- \`${pattern.label}\`: ${number.format(row.previous)} → ${number.format(row.current)} (+${number.format(row.current - row.previous)})`]
      : [];
  });
  return rows.length
    ? [...lines, '', `Comparado con el tramo anterior (${formatTableTimeRange(previous)}):`, ...rows].join('\n')
    : lines.join('\n');
}
