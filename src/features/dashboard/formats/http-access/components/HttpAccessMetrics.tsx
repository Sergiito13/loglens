import type { HttpAccessSummary } from '../../../../../core/logs/analysis/httpAccessSummary';
import { MetricCard } from '../../../components/MetricCard';
import { formatServedBytes, httpNumber, httpPercent, httpShare } from '../httpAccessPresentation';

export function HttpAccessMetrics({ summary }: { summary: HttpAccessSummary }) {
  const { requests, statusFamilies, overview: { bytes } } = summary;
  const detail = bytes.recorded === requests && requests > 0
    ? 'Bytes de respuesta registrados'
    : bytes.recorded > 0
      ? 'Medidos en ' + httpNumber.format(bytes.recorded) + ' de ' + httpNumber.format(requests) + ' peticiones'
      : 'Sin tamaños de respuesta informados';

  return (
    <section className="ll-dash-metrics ll-http-metrics" aria-label="Resumen HTTP">
      <MetricCard label="Peticiones" value={requests} detail="Archivo completo" icon="trend" tone="violet" />
      <MetricCard label="Errores 5xx" value={statusFamilies['5xx']} detail={httpPercent.format(httpShare(statusFamilies['5xx'], requests)) + ' del total'} icon="error" tone="pink" />
      <MetricCard label="Errores 4xx" value={statusFamilies['4xx']} detail={httpPercent.format(httpShare(statusFamilies['4xx'], requests)) + ' del total'} icon="error" tone="orange" />
      <MetricCard label="Datos servidos" value={bytes.recorded ? formatServedBytes(bytes.total) : 'Sin datos'} detail={detail} icon="download" tone="purple" />
    </section>
  );
}
