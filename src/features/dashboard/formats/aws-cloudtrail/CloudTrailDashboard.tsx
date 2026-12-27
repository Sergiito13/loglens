import { useState } from 'react';
import { CLOUDTRAIL_FORMAT, CLOUDTRAIL_NAME } from '../../../../core/logs/parsers/cloudTrailSyntax';
import type { CloudTrailSummary } from '../../../../core/logs/analysis/cloudTrailSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { CloudTrailTable } from './CloudTrailTable';
import './CloudTrailDashboard.css';

type Props = DashboardProps & { summary: CloudTrailSummary };
const number = new Intl.NumberFormat('es-ES');

function Ranking({ title, groups, omitted }: { title: string; groups: CloudTrailSummary['services']; omitted: number }) {
  return <section className="ll-dash-panel">
    <h2>{title}</h2>
    <p>Top 10 por número de eventos. Los errores requieren un código explícito.</p>
    {omitted > 0 && <p role="status">Ranking parcial: {number.format(omitted)} eventos en grupos no retenidos.</p>}
    {groups.length ? <ol className="ll-ct-rank">{groups.map(group => <li key={group.name}>
      <span>{group.name}</span><strong>{number.format(group.events)} · {number.format(group.explicitErrors)} errores</strong>
    </li>)}</ol> : <p className="ll-dash-empty">Sin eventos agrupables.</p>}
  </section>;
}

export function CloudTrailDashboard({ file, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ line?: number } | null>(null);
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{CLOUDTRAIL_NAME}</h1>
        <p>Auditoría de eventos de AWS desde una exportación local. No se conecta a AWS ni se ejecutan operaciones.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button className="ll-dash-new" type="button" onClick={() => setEditor({})}>Abrir en el editor</button>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de CloudTrail">
      <MetricCard label="Eventos" value={summary.events} detail="Registros CloudTrail válidos" icon="file" tone="violet" />
      <MetricCard label="Errores explícitos" value={summary.explicitErrors} detail="Con errorCode registrado" icon="error" tone="pink" />
      <MetricCard label="Sin código de error" value={summary.withoutErrorCode} detail="No implica éxito de la operación" icon="critical" tone="purple" />
      <MetricCard label="Elementos omitidos" value={summary.invalidItems} detail="Sin estructura compatible" icon="warning" tone="orange" />
    </section>
    <div className="ll-ct-rankings">
      <Ranking title="Servicios" groups={summary.services} omitted={summary.omitted.services} />
      <Ranking title="Operaciones" groups={summary.actions} omitted={summary.omitted.actions} />
      <Ranking title="Tipos de identidad" groups={summary.identityTypes} omitted={summary.omitted.identityTypes} />
    </div>
    <CloudTrailTable rows={summary.rows} onOpen={line => setEditor({ line })} />
    {editor && <LogExplorer file={file} formatId={CLOUDTRAIL_FORMAT} format={CLOUDTRAIL_NAME} problem={null}
      totalRecords={summary.events} initialLine={editor.line} onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}

