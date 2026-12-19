import { useState } from 'react';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { HttpAccessActivityPanel } from '../http-access/components/HttpAccessActivityPanel';
import '../http-access/HttpAccessDashboard.css';
import { CADDY_ACCESS_NAME } from '../../../../core/logs/parsers/caddyAccessSyntax';
import type { CaddyAccessSummary } from '../../../../core/logs/analysis/caddyAccessSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './CaddyAccessDashboard.css';

type Props = DashboardProps & { summary: CaddyAccessSummary };
const caddyNumber = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const caddyLatency = (value: number) => value > 0 && value < .001 ? '<0,001 ms' : caddyNumber.format(value) + ' ms';

export function CaddyAccessDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ line?: number; filters?: EditorFilterValues; trigger: HTMLButtonElement } | null>(null);
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={
      <button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>
    } />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{CADDY_ACCESS_NAME}</h1>
        <p>Tráfico, errores y latencia de las peticiones registradas por Caddy.</p></div>
      <div className="ll-dash-file ll-caddy-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{caddyNumber.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Caddy">
      <MetricCard label="Peticiones" value={summary.requests} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="HTTP 4xx" value={summary.statusFamilies['4xx']} detail="Respuestas de cliente" icon="warning" tone="orange" />
      <MetricCard label="HTTP 5xx" value={summary.statusFamilies['5xx']} detail="Errores de servidor" icon="error" tone="pink" />
      <MetricCard label="Latencia p95" value={summary.p95Ms === null ? 'Sin datos' : caddyLatency(summary.p95Ms)}
        detail={summary.latencySamples ? 'Estimación · ' + caddyNumber.format(summary.latencySamples) + ' muestras' : 'Sin duraciones válidas'}
        icon="trend" tone="purple" />
    </section>
    {summary.loggedNop > 0 && <p className="ll-dash-muted">{caddyNumber.format(summary.loggedNop)} registros NOP con estado 0, fuera del gráfico HTTP.</p>}
    <div className="ll-caddy-actions">
      {(['4xx', '5xx'] as const).map(family => summary.statusFamilies[family] > 0 &&
        <button key={family} type="button" className="ll-dash-new"
          onClick={event => setEditor({ filters: { status: family }, trigger: event.currentTarget })}>Ver HTTP {family}</button>)}
    </div>
    <div className="ll-caddy-panels">
      <HttpAccessActivityPanel activity={summary.activity} onOpenPeak={(line, trigger) => setEditor({ line, trigger })} />
      <section className="ll-dash-panel" aria-label="Rutas lentas por dominio">
      <h2>Rutas lentas por dominio</h2>
      <p className="ll-dash-muted">Método y ruta, sin parámetros. p95 estimado.</p>
      {summary.slowRoutes.length === 0 ? <p>No hay rutas con duración registrada.</p> :
        <ol className="ll-caddy-routes">{summary.slowRoutes.map(route => <li key={JSON.stringify([route.host, route.method, route.path])}>
          <div><button type="button" className="ll-caddy-route"
            title="Abrir la petición más lenta de esta ruta en el editor"
            onClick={event => setEditor({ line: route.line, trigger: event.currentTarget })}>{route.method} {route.path}</button>
            <small>{route.host}</small></div>
          <div><strong>{caddyLatency(route.p95Ms)}</strong><small>{caddyNumber.format(route.samples)} muestras</small></div>
        </li>)}</ol>}
      {summary.omittedRouteSamples > 0 && <p className="ll-dash-muted">{caddyNumber.format(summary.omittedRouteSamples)} muestras fuera del límite de 256 rutas; sí cuentan en el p95 global.</p>}
    </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={CADDY_ACCESS_NAME} problem={null}
    initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.requests}
    onBack={() => {
      setEditor(null);
      requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
    }} />}
  </>;
}
