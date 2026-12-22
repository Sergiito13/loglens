import { SYSLOG_NAME } from '../../../../core/logs/parsers/syslogSyntax';
import type { SyslogSummary } from '../../../../core/logs/analysis/syslogSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';

type Props = DashboardProps & { summary: SyslogSummary };

export function SyslogDashboard({ file, result, summary, onNewFile }: Props) {
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
        <h1>{SYSLOG_NAME}</h1>
        <p>Eventos de servidores, servicios y equipos de red.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>RFC 3164 / 5424 · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{result.invalidLines} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Syslog">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Prioridad WARNING" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="Severidades 0–3" icon="error" tone="pink" />
      <MetricCard label="Hosts" value={summary.untrackedHostEvents ? summary.hostCount + '+' : summary.hostCount}
        detail="Orígenes identificados" icon="trend" tone="purple" />
    </section>
    {summary.undated > 0 && <p className="ll-dash-muted">{summary.undated} eventos sin fecha absoluta; no se incluyen en la gráfica temporal.</p>}
    {summary.unknownPriority > 0 && <p className="ll-dash-muted">{summary.unknownPriority} eventos sin prioridad: la severidad es desconocida.</p>}
  </DashboardLayout>;
}
