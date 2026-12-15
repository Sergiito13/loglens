import { useState } from 'react';
import { SYSTEMD_JOURNAL_FORMAT, SYSTEMD_JOURNAL_NAME } from '../../../../core/logs/parsers/systemdJournalJson.parser';
import type { JournalGroupSummary, SystemdJournalDashboardSummary } from '../../../../core/logs/analysis/systemdJournalDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { SYSTEMD_JOURNAL_ERROR_FILTER } from '../../../../core/editor/adapters/systemdJournalJson.adapter';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './SystemdJournalDashboard.css';

type Target = { filters?: EditorFilterValues; line?: number };
const format = new Intl.NumberFormat('es-ES');
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });

function Groups({ id, title, summary, filter, onOpen }: {
  id: string; title: string; summary: JournalGroupSummary; filter: 'service' | 'bootId'; onOpen: (target: Target) => void;
}) {
  return (
    <section className="ll-dash-panel" aria-labelledby={id}>
      <div className="ll-dash-panel-heading"><div><h2 id={id}>{title}</h2><p>Hasta 10 grupos, ordenados por errores.</p></div></div>
      {summary.groups.length > 0 ? <ul className="ll-journal-list">
        {summary.groups.map(({ key, events, errors, warnings }) => (
          <li key={key}><button type="button" onClick={() => onOpen({ filters: { [filter]: key } })}>
            <span>{key}<small>{format.format(errors)} errores · {format.format(warnings)} avisos</small></span>
            <strong>{format.format(events)} eventos</strong>
          </button></li>
        ))}
      </ul> : <p className="ll-dash-empty">No hay grupos para mostrar.</p>}
      {summary.ungroupedEvents > 0 && <p className="ll-dash-note">{format.format(summary.ungroupedEvents)} eventos sin grupo utilizable.</p>}
      {summary.omittedEvents > 0 && <p className="ll-dash-note">Desglose parcial: {format.format(summary.omittedEvents)} eventos superaron el límite de grupos. Los totales no cambian.</p>}
    </section>
  );
}

function Trend({ trend }: { trend: NonNullable<SystemdJournalDashboardSummary['trend']> }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0];
  const last = trend.buckets.at(-1)!;
  return <>
    <p className="ll-journal-legend"><span>Rosa: errores</span><span>Naranja: avisos</span><span>{format.format(trend.stepMs / 1000)} s por barra · UTC</span></p>
    <div className="ll-journal-chart" aria-hidden="true">
      {trend.buckets.map(({ time, errors, warnings }) => <div key={time} className="ll-journal-column"
        title={date.format(time) + ': ' + format.format(errors) + ' errores / ' + format.format(warnings) + ' avisos'}>
        <span className="ll-journal-error" style={{ height: errors / peak * 100 + '%' }} />
        <span className="ll-journal-warning" style={{ height: warnings / peak * 100 + '%' }} />
      </div>)}
    </div>
    <div className="ll-journal-axis"><time>{date.format(first.time)}</time>{last.time !== first.time && <time>{date.format(last.time)}</time>}</div>
    <details className="ll-journal-details"><summary>Ver datos del gráfico</summary>
      <table><thead><tr><th scope="col">Inicio del tramo (UTC)</th><th scope="col">Errores</th><th scope="col">Avisos</th></tr></thead>
        <tbody>{trend.buckets.map(({ time, errors, warnings }) => <tr key={time}>
          <th scope="row">{date.format(time)}</th><td>{format.format(errors)}</td><td>{format.format(warnings)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </>;
}

export function SystemdJournalDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: SystemdJournalDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{SYSTEMD_JOURNAL_NAME}</h1><p>Revisa qué servicio falló y en qué arranque quedó registrado.</p></div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir en el editor</button>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de systemd Journal">
      <MetricCard label="Eventos" value={result.parsedLines} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.errors} detail="Prioridades syslog 0–3" icon="error" tone="pink" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Prioridad syslog 4" icon="warning" tone="orange" />
      <MetricCard label="Líneas no válidas" value={result.invalidLines} detail="No entran en los recuentos" icon="critical" tone="purple" />
    </section>
    <div className="ll-journal-actions">
      {summary.unknown > 0 && <p className="ll-dash-note">{format.format(summary.unknown)} eventos sin prioridad reconocida.</p>}
      {summary.errors > 0 && <button type="button" className="ll-dash-new" onClick={() => setEditor({ filters: { level: SYSTEMD_JOURNAL_ERROR_FILTER } })}>Ver solo errores</button>}
    </div>
    <section className="ll-dash-panel" aria-labelledby="journal-trend">
      <div className="ll-dash-panel-heading"><div><h2 id="journal-trend">Errores y avisos en el tiempo</h2></div></div>
      {summary.trend ? <Trend trend={summary.trend} /> : <p className="ll-dash-empty">No hay errores ni avisos con fecha.</p>}
    </section>
    <div className="ll-journal-groups">
      <Groups id="journal-services" title="Servicios" summary={summary.services} filter="service" onOpen={setEditor} />
      <Groups id="journal-boots" title="Arranques" summary={summary.boots} filter="bootId" onOpen={setEditor} />
    </div>
    <section className="ll-dash-panel" aria-labelledby="journal-recent">
      <div className="ll-dash-panel-heading"><div><h2 id="journal-recent">Errores más recientes</h2><p>Abre el evento en su línea original.</p></div></div>
      {summary.recentErrors.length > 0 ? <ul className="ll-journal-list">
        {summary.recentErrors.map(({ line, time, service, message }) => <li key={line}>
          <button type="button" onClick={() => setEditor({ line })}>
            <span>{message || 'Mensaje no disponible'}<small>{[date.format(time) + ' UTC', service].filter(Boolean).join(' · ')}</small></span>
            <strong>Línea {format.format(line)}</strong>
          </button>
        </li>)}
      </ul> : <p className="ll-dash-empty">Este archivo no contiene errores con fecha.</p>}
    </section>
    {editor && <LogExplorer file={file} formatId={SYSTEMD_JOURNAL_FORMAT} format={SYSTEMD_JOURNAL_NAME}
      problem={null} totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line}
      onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
