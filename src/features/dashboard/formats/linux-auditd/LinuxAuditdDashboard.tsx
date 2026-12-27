import { useState } from 'react';
import { LINUX_AUDITD_NAME, type AuditOutcome } from '../../../../core/logs/parsers/linuxAuditd.parser';
import type { AuditRecordGroup, AuditSummary } from '../../../../core/logs/analysis/linuxAuditdSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import '../syslog/SyslogDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues };
const nf = new Intl.NumberFormat('es-ES');
const outcomeLabels: Record<AuditOutcome, string> = {
  success: 'Éxito registrado', failure: 'Fallo registrado', mixed: 'Resultados contradictorios', unknown: 'Sin resultado explícito',
};

function AuditRanking({ title, groups, omitted, onOpen }: {
  title: string; groups: AuditRecordGroup[]; omitted: number;
  onOpen(group: AuditRecordGroup, trigger: HTMLButtonElement): void;
}) {
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-dash-panel-heading"><div><h2>{title}</h2><p>Registros físicos agrupados por valor explícito.</p></div></div>
    {groups.length ? <ol className="ll-syslog-ranking">{groups.map(group =>
      <li key={group.name}><button className="ll-syslog-row" type="button" onClick={event => onOpen(group, event.currentTarget)}>
        <code>{group.name}</code><strong>{nf.format(group.count)}</strong>
      </button></li>)}</ol> : <p className="ll-dash-muted">Sin datos registrados.</p>}
    {omitted > 0 && <p className="ll-dash-muted">{nf.format(omitted)} registros de grupos no retenidos por el límite.</p>}
  </section>;
}

export function LinuxAuditdDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: AuditSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: AuditRecordGroup, trigger: HTMLButtonElement) =>
    setEditor({ filters: { [id]: group.name }, line: group.firstLine, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{LINUX_AUDITD_NAME}</h1>
        <p>Registros de auditoría agrupados por host e identificador original. No se asigna severidad ni se infiere un incidente.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>Texto nativo · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de Auditd">
      <MetricCard label="Registros válidos" value={summary.records} detail="Líneas físicas interpretadas" icon="file" tone="violet" />
      <MetricCard label="Eventos agrupados" value={summary.groupedEvents} detail={summary.ungroupedRecords ? 'Agrupación parcial' : 'Host, fecha y serial exactos'} icon="trend" tone="purple" />
      <MetricCard label="Éxito explícito" value={summary.outcomes.success} detail="Eventos agrupados sin resultado contrario" icon="file" tone="violet" />
      <MetricCard label="Fallo explícito" value={summary.outcomes.failure} detail="Resultado observado, no severidad" icon="warning" tone="orange" />
    </section>
    {summary.ungroupedRecords > 0 && <p className="ll-dash-muted">{nf.format(summary.ungroupedRecords)} registros válidos sin agrupar por límite de cardinalidad. Los totales de eventos y resultados son parciales.</p>}
    <div className="ll-syslog-overview">
      <section className="ll-dash-panel" aria-label="Resultados observados">
        <div className="ll-dash-panel-heading"><div><h2>Resultados observados</h2><p>Solo campos explícitos; el recuento se refiere a eventos agrupados.</p></div></div>
        <ul className="ll-syslog-ranking">{Object.entries(summary.outcomes).map(([outcome, count]) =>
          <li key={outcome}><span className="ll-syslog-row"><span>{outcomeLabels[outcome as AuditOutcome]}</span><strong>{nf.format(count)}</strong></span></li>)}</ul>
      </section>
      <AuditRanking title="Tipos de registro" groups={summary.recordTypes} omitted={summary.omittedTypes} onOpen={open('auditType')} />
      <AuditRanking title="Hosts registrados" groups={summary.hosts} omitted={summary.omittedHosts} onOpen={open('auditHost')} />
      <section className="ll-dash-panel" aria-label="Últimos eventos agrupados">
        <div className="ll-dash-panel-heading"><div><h2>Últimos eventos agrupados</h2><p>Fecha UTC; las líneas del evento pueden estar intercaladas. Abre todos sus registros originales.</p></div></div>
        {summary.latestEvents.length ? <ol className="ll-syslog-ranking">{summary.latestEvents.map(event =>
          <li key={event.key}><button type="button" className="ll-syslog-row" onClick={click => setEditor({ filters: { auditEvent: event.key }, line: event.firstLine, trigger: click.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{event.auditId} · {event.host ?? 'Sin host'}</code><small>{event.timestamp} · {outcomeLabels[event.outcome]}</small></span>
            <span>{nf.format(event.records)} registros · Línea {nf.format(event.firstLine)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay eventos agrupados.</p>}
      </section>
    </div>
    {summary.recordsWithoutHost > 0 && <p className="ll-dash-muted">{nf.format(summary.recordsWithoutHost)} registros físicos sin host explícito.</p>}
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={LINUX_AUDITD_NAME} problem={null} totalRecords={summary.records}
    initialLine={editor.line} initialFilters={editor.filters}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
