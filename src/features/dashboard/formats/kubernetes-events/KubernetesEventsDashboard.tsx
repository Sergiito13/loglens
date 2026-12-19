import { useState } from 'react';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { KubernetesEventTable } from './KubernetesEventTable';
import { KUBERNETES_EVENTS_NAME, KUBERNETES_EVENTS_FORMAT } from '../../../../core/logs/parsers/kubernetesEventsSyntax';
import type { KubernetesEventsSummary } from '../../../../core/logs/analysis/kubernetesEventsSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './KubernetesEventsDashboard.css';

type Props = DashboardProps & { summary: KubernetesEventsSummary };
const number = new Intl.NumberFormat('es-ES');

function Ranking({ title, groups }: { title: string; groups: KubernetesEventsSummary['reasons'] }) {
  return <section className="ll-dash-panel">
    <h2>{title}</h2>
    {groups.length ? <ol className="ll-k8s-rank">{groups.map((group) => <li key={group.name}>
      <span>{group.name}</span><strong>{number.format(group.events)}</strong>
    </li>)}</ol> : <p className="ll-dash-empty">No hay avisos para agrupar.</p>}
  </section>;
}

export function KubernetesEventsDashboard({ file, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ line?: number } | null>(null);
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{KUBERNETES_EVENTS_NAME}</h1>
        <p>Diagnóstico de avisos del clúster a partir de un archivo local. No incluye los logs internos de los contenedores.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button className="ll-dash-new" type="button" onClick={() => setEditor({})}>Abrir en el editor</button></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Kubernetes">
      <MetricCard label="Eventos" value={summary.events} detail="Objetos Event válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Eventos de tipo Warning" icon="warning" tone="orange" />
      <MetricCard label="Ocurrencias" value={summary.occurrences} detail="Incluye repeticiones informadas por Kubernetes" icon="critical" tone="purple" />
      <MetricCard label="Elementos omitidos" value={summary.invalidItems} detail="Elementos sin estructura de evento" icon="error" tone="pink" />
    </section>
    <div className="ll-k8s-rankings">
      <Ranking title="Avisos por motivo" groups={summary.reasons} />
      <Ranking title="Avisos por namespace" groups={summary.namespaces} />
      <Ranking title="Recursos con más avisos" groups={summary.resources} />
    </div>
    <KubernetesEventTable rows={summary.rows} onOpen={(line) => setEditor({ line })} />
    {editor && <LogExplorer file={file} formatId={KUBERNETES_EVENTS_FORMAT} format={KUBERNETES_EVENTS_NAME} problem={null}
      totalRecords={summary.events} initialLine={editor.line} onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
