import type { IisW3cSummary } from '../../../../core/logs/analysis/iisW3cSummary';
import { IIS_W3C_NAME } from '../../../../core/logs/parsers/iisW3cSyntax';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { httpNumber } from '../http-access/httpAccessPresentation';

type Props = DashboardProps & { summary: IisW3cSummary };

export function IisW3cDashboard({ file, result, summary, onNewFile }: Props) {
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{IIS_W3C_NAME}</h1>
        <p>Tráfico, subestados y tiempos registrados por Microsoft IIS.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>W3C · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{httpNumber.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de IIS">
      <MetricCard label="Peticiones" value={summary.requests} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="HTTP 4xx" value={summary.missingStatus === summary.requests ? 'Sin datos' : summary.statusFamilies['4xx']} detail="Respuestas de cliente" icon="warning" tone="orange" />
      <MetricCard label="HTTP 5xx" value={summary.missingStatus === summary.requests ? 'Sin datos' : summary.statusFamilies['5xx']} detail="Errores de servidor" icon="error" tone="pink" />
      <MetricCard label="Latencia p95" value={summary.p95Ms === null ? 'Sin datos' : httpNumber.format(summary.p95Ms) + ' ms'}
        detail={summary.latencySamples ? 'Estimación · ' + httpNumber.format(summary.latencySamples) + ' muestras' : 'Sin duraciones válidas'} icon="trend" tone="purple" />
    </section>
    {summary.missingStatus > 0 && <p className="ll-dash-muted">{httpNumber.format(summary.missingStatus)} peticiones sin estado HTTP registrado.</p>}
  </DashboardLayout>;
}
