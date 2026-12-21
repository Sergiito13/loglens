import type { NextcloudSummary } from '../../../../core/logs/analysis/nextcloudSummary';
import { NEXTCLOUD_NAME } from '../../../../core/logs/parsers/nextcloudSyntax';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';

const number = new Intl.NumberFormat('es-ES');
type Props = DashboardProps & { summary: NextcloudSummary };

export function NextcloudDashboard({ file, result, summary, onNewFile }: Props) {
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
        <h1>{NEXTCLOUD_NAME}</h1>
        <p>Diagnóstico de aplicaciones, sincronización y peticiones del servidor.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>JSON nativo · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{number.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Nextcloud">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel WARNING" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="Niveles ERROR y FATAL" icon="error" tone="pink" />
      <MetricCard label="Apps afectadas" value={summary.unlistedAppEvents ? summary.affectedApps + '+' : summary.affectedApps}
        detail="Con avisos o errores registrados" icon="trend" tone="purple" />
    </section>
  </DashboardLayout>;
}
