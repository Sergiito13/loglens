import { useState } from 'react';
import { SYSLOG_NAME } from '../../../../core/logs/parsers/syslogSyntax';
import type { SyslogGroup, SyslogSummary } from '../../../../core/logs/analysis/syslogSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createSyslogErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { SyslogRanking } from './SyslogRanking';
import './SyslogDashboard.css';

type Props = DashboardProps & { summary: SyslogSummary };
type Target = { trigger: HTMLButtonElement; filters?: EditorFilterValues; line?: number; range?: TableTimeRange };
const number = new Intl.NumberFormat('es-ES');

export function SyslogDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: SyslogGroup, trigger: HTMLButtonElement) =>
    setEditor({ filters: { [id]: group.name }, line: group.firstLine, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={
      <button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>
    } />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
        <h1>{SYSLOG_NAME}</h1>
        <p>Eventos de servidores, servicios y equipos de red.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>RFC 3164 / 5424 · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{number.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de Syslog">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Prioridad WARNING" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="Severidades 0–3" icon="error" tone="pink" />
      <MetricCard label="Hosts" value={summary.untrackedHostEvents ? summary.hostCount + '+' : summary.hostCount}
        detail="Orígenes identificados" icon="trend" tone="purple" />
    </section>
    <div className="ll-syslog-context">
      <span>RFC 5424: {number.format(summary.modern)} · RFC 3164: {number.format(summary.legacy)}</span>
      {summary.undated > 0 && <span>{number.format(summary.undated)} eventos sin fecha absoluta; no se incluyen en la gráfica temporal.</span>}
      {summary.unknownPriority > 0 && <span>{number.format(summary.unknownPriority)} eventos sin prioridad: la severidad es desconocida.</span>}
    </div>
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="syslog" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createSyslogErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Severidades" description="Prioridad original del evento" groups={summary.levels} onOpen={open('level')} />
      <SyslogRanking title="Hosts" description="Orígenes con más errores entre los registrados" groups={summary.hosts} omitted={summary.untrackedHostEvents} onOpen={open('host')} />
      <SyslogRanking title="Servicios" description="Aplicaciones con más errores entre las registradas" groups={summary.apps} omitted={summary.untrackedAppEvents} onOpen={open('app')} />
      <SyslogRanking title="Facilities" description="Categorías de origen según PRI" groups={summary.facilities} onOpen={open('facility')} />
    </div>
  </DashboardLayout>
  {editor && (
    <LogExplorer file={file} formatId={result.format} format={SYSLOG_NAME} problem={null} totalRecords={summary.events}
      initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
      onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />
  )}
  </>;
}
