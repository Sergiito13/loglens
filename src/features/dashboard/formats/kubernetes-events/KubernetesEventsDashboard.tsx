import { useState } from 'react';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { KubernetesEventTable } from './KubernetesEventTable';
import { KUBERNETES_EVENTS_NAME, KUBERNETES_EVENTS_FORMAT } from '../../../../core/logs/parsers/kubernetesEventsSyntax';
import type { KubernetesEventsSummary, KubernetesEventGroup } from '../../../../core/logs/analysis/kubernetesEventsSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './KubernetesEventsDashboard.css';

type Props = DashboardProps & { summary: KubernetesEventsSummary };
type Target = { line?: number; filters?: EditorFilterValues; trigger?: HTMLButtonElement };
type Open = (target: Target) => void;
const number = new Intl.NumberFormat('es-ES');
const percent = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, style: 'percent' });
const choices = (groups: KubernetesEventGroup[]) => groups.map(group => ({ value: group.filterValue, label: group.name }));
const share = (n: number, total: number) => total ? n / total : 0;

function Ranking({ title, caption, groups, filter, total, open }: {
  title: string; caption: string; groups: KubernetesEventGroup[]; filter: string; total: number; open: Open;
}) {
  return <section className="ll-dash-panel">
    <div className="ll-k8s-heading"><div><h2>{title}</h2><p>{caption}</p></div><span>TOP 10</span></div>
    {groups.length ? <ol className="ll-k8s-rank">{groups.map(group =>
      <li key={group.filterValue}><button type="button" className="ll-k8s-rank-row" onClick={event => open({ filters: { kubeType: 'Warning', [filter]: group.filterValue }, trigger: event.currentTarget })}>
        <span><code>{group.name}</code><span className="ll-k8s-track"><i style={{ width: share(group.occurrences, total) * 100 + '%' }} /></span></span>
        <span className="ll-k8s-rank-count"><strong>{number.format(group.occurrences)}</strong><small>{number.format(group.events)} eventos</small></span>
      </button></li>)}</ol> : <p className="ll-dash-empty">No hay avisos para agrupar.</p>}
  </section>;
}

function EventTypes({ summary, open }: { summary: KubernetesEventsSummary; open: Open }) {
  const values = [
    { type: 'Warning', count: summary.warnings, color: 'warning' },
    { type: 'Normal', count: summary.normal, color: 'normal' },
    { type: 'other', count: summary.events - summary.warnings - summary.normal, color: 'other' },
  ];
  return <section className="ll-dash-panel">
    <div className="ll-k8s-heading"><div><h2>Tipos de evento</h2><p>Clasificación original de Kubernetes.</p></div><span>EVENTOS</span></div>
    <div className="ll-k8s-typebar" aria-hidden="true">{values.map(item => <i key={item.type} className={'ll-k8s-' + item.color}
      style={{ width: share(item.count, summary.events) * 100 + '%' }} />)}</div>
    <ol className="ll-k8s-rank">{values.map(item => <li key={item.type}>
      <button className={'ll-k8s-rank-row ll-k8s-' + item.color} type="button" disabled={!item.count}
        onClick={event => open({ filters: { kubeType: item.type }, trigger: event.currentTarget })}>
        <span><code>{item.type === 'other' ? 'Otros tipos' : item.type}</code></span>
        <span className="ll-k8s-rank-count"><strong>{number.format(item.count)}</strong><small>{percent.format(share(item.count, summary.events))}</small></span>
      </button>
    </li>)}</ol>
    <p className="ll-dash-muted">Un Warning no equivale por sí solo a un fallo crítico. Las ocurrencias son repeticiones declaradas, no recuentos de reinicios ni métricas de los pods.</p>
  </section>;
}

export function KubernetesEventsDashboard({ file, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<Target | null>(null);
  const metrics = [
    { label: 'Eventos', value: summary.events, detail: 'Objetos Event válidos', icon: 'file', tone: 'violet', filters: { kubeType: 'event' } },
    { label: 'Avisos', value: summary.warnings, detail: 'Tipo Warning', icon: 'warning', tone: 'orange', filters: { kubeType: 'Warning' } },
    { label: 'Avisos repetidos', value: summary.repeatedWarnings, detail: number.format(summary.warningOccurrences) + ' ocurrencias Warning en total', icon: 'trend', tone: 'pink', filters: { kubeType: 'Warning', kubeRepeat: 'repeated' } },
    { label: 'Objetos afectados', value: summary.affectedResources, detail: 'Namespace, tipo y nombre únicos', icon: 'critical', tone: 'purple', filters: { kubeType: 'Warning' } },
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button className="ll-dash-new" type="button" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{KUBERNETES_EVENTS_NAME}</h1>
        <p>Diagnóstico de objetos afectados, motivos recurrentes y namespaces del clúster. No incluye logs internos de contenedores.</p></div>
      <div className="ll-dash-file ll-k8s-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span><span>{number.format(summary.invalidItems)} elementos omitidos</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Kubernetes">
      {metrics.map(({ filters, ...metric }) => <div className="ll-k8s-metric" key={metric.label}><MetricCard {...metric} />
        <button type="button" className="ll-k8s-metric-action" disabled={!metric.value} aria-label={'Ver ' + metric.label + ' en el editor'}
          onClick={event => setEditor({ filters: filters as EditorFilterValues, trigger: event.currentTarget })} /></div>)}
    </section>
    <div className="ll-k8s-rankings">
      <Ranking title="Motivos con más recurrencia" caption="Ordenados por ocurrencias de avisos; cada objeto Event cuenta por separado." groups={summary.reasons} filter="kubeReason" total={summary.warningOccurrences} open={setEditor} />
      <EventTypes summary={summary} open={setEditor} />
      <Ranking title="Recursos con más avisos" caption="Objetos concretos, separados por namespace." groups={summary.resources} filter="kubeResource" total={summary.warningOccurrences} open={setEditor} />
      <Ranking title="Avisos por namespace" caption="Dónde se concentra la actividad Warning." groups={summary.namespaces} filter="kubeNamespace" total={summary.warningOccurrences} open={setEditor} />
    </div>
    <p className="ll-k8s-source-note">{number.format(summary.occurrences)} ocurrencias totales del archivo. Los filtros del editor muestran las líneas originales de los objetos coincidentes. En JSON compacto, varios eventos pueden compartir una línea.</p>
    <KubernetesEventTable rows={summary.rows} onOpen={(line, trigger) => setEditor({ line, filters: { kubeEventLine: String(line) }, trigger })} />
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={KUBERNETES_EVENTS_FORMAT} format={KUBERNETES_EVENTS_NAME} problem={null}
    totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters} filterChoices={{ kubeReason: choices(summary.reasons), kubeNamespace: choices(summary.namespaces), kubeResource: choices(summary.resources), kubeEventLine: editor.line ? [{ value: String(editor.line), label: 'Línea ' + number.format(editor.line) }] : [] }} onBack={() => {
      setEditor(null); if (editor.trigger) requestAnimationFrame(() => editor.trigger?.focus({ preventScroll: true }));
    }} />}
  </>;
}
