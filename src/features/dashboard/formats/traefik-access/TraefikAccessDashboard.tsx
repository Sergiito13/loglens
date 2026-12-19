import { useState } from 'react';
import { LogExplorer } from '../../../explorer/LogExplorer';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { TRAEFIK_ACCESS_FORMAT, TRAEFIK_ACCESS_NAME } from '../../../../core/logs/parsers/traefikAccessSyntax';
import type { TraefikAccessSummary } from '../../../../core/logs/analysis/traefikAccessSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './TraefikAccessDashboard.css';

type Props = DashboardProps & { summary: TraefikAccessSummary };
const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

function EditorLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="ll-dash-new" type="button" onClick={onClick}>{label}</button>;
}

export function TraefikAccessDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ line?: number; filters?: EditorFilterValues } | null>(null);
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{TRAEFIK_ACCESS_NAME}</h1>
        <p>Analiza el código que recibió el cliente y el resultado que Traefik registró al intentar contactar con el backend.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <EditorLink label="Abrir en el editor" onClick={() => setEditor({})} />
        <EditorLink label="Ver HTTP 5xx al cliente" onClick={() => setEditor({ filters: { downstreamStatus: '5xx' } })} />
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Traefik">
      <MetricCard label="Peticiones" value={summary.requests} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="HTTP 5xx al cliente" value={summary.client5xx} detail="DownstreamStatus" icon="error" tone="pink" />
      <MetricCard label="HTTP 5xx al hacer proxy" value={summary.proxyOutcome5xx} detail="OriginStatus: incluye fallos de conexión" icon="warning" tone="orange" />
      <MetricCard label="Peticiones con reintento" value={summary.retriedRequests} detail="RetryAttempts mayor que cero" icon="critical" tone="purple" />
    </section>
    <p>OriginStatus: {number.format(summary.noProxyReported)} con valor 0 (sin proxy al backend), {number.format(summary.missingOrigin)} sin dato.
      Líneas no reconocidas: {number.format(result.invalidLines)}.</p>
    <div className="ll-traefik-rankings">
      <section className="ll-dash-panel">
        <h2>Latencia p95 por servicio</h2>
        <p>Límite superior aproximado del tiempo total, en ms.</p>
        {summary.services.length ? <ol>{summary.services.map(service => <li key={service.name}>
          <EditorLink label={service.name} onClick={() => setEditor({ filters: { service: service.name } })} /> <strong>{number.format(service.p95MsUpperBound)} ms</strong> ({number.format(service.samples)} muestras)
        </li>)}</ol> : <p>No hay servicios con duración informada.</p>}
        {summary.omittedServiceSamples > 0 && <p>{number.format(summary.omittedServiceSamples)} muestras fuera del límite de 256 servicios distintos.</p>}
      </section>
      <section className="ll-dash-panel">
        <h2>Rutas con más respuestas 5xx al cliente</h2>
        {summary.routes.length ? <ol>{summary.routes.map(route => <li key={route.name}>
          <span>{route.name}</span> <strong>{number.format(route.failures)}</strong>{' '}
          <EditorLink label={'Línea ' + route.line} onClick={() => setEditor({ line: route.line })} />
        </li>)}</ol> : <p>No hay respuestas HTTP 5xx al cliente.</p>}
        {summary.omittedRouteFailures > 0 && <p>{number.format(summary.omittedRouteFailures)} fallos fuera del límite de 256 rutas distintas.</p>}
      </section>
    </div>
    {editor && <LogExplorer file={file} formatId={TRAEFIK_ACCESS_FORMAT} format={TRAEFIK_ACCESS_NAME}
      totalRecords={summary.requests} problem={null} initialLine={editor.line} initialFilters={editor.filters}
      onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
