import { useState } from 'react';
import { DOCKER_COMPOSE_FORMAT, DOCKER_COMPOSE_NAME } from '../../../../core/logs/parsers/dockerCompose.parser';
import type { DockerComposeSummary } from '../../../../core/logs/analysis/dockerComposeSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { DashboardProps } from '../../types';
import './DockerComposeDashboard.css';

type Props = DashboardProps & { summary: DockerComposeSummary };
type EditorSelection = { container?: string; filters?: EditorFilterValues; line?: number; windowLabel?: string };

const number = new Intl.NumberFormat('es-ES');
const share = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const PAGE_SIZE = 12;

function ComposeTime({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value ? <time dateTime={value}>{displayTimestamp(value)}</time> : 'Sin datos'}</dd>
    </div>
  );
}

export function DockerComposeDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<EditorSelection | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const needle = search.trim().toLowerCase();
  const containers = summary.containers.filter(({ container }) => container.toLowerCase().includes(needle));
  const pageCount = Math.ceil(containers.length / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const displayed = containers.slice(start, start + PAGE_SIZE);
  const incomplete = summary.omittedContainerLines > 0;
  const activity=summary.activity;
  const peak=activity?.buckets.reduce((best,b)=>b.lines>best.lines?b:best,activity.buckets[0]);
  const top=summary.containers[0];
  const formatTime=(time:number)=>new Date(time).toISOString().replace('T',' ').slice(0,19);
  const windowTarget=(time:number):EditorSelection=>({filters:{dcWindow:time+':'+(time+(activity?.stepMs??1000))},windowLabel:formatTime(time)+' UTC'});

  return (
    <DashboardLayout>
      <DashboardHeader onNewFile={onNewFile} />
      <section className="ll-dash-intro">
        <div>
          <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
          <h1>{DOCKER_COMPOSE_NAME}</h1>
          <p>Compara la actividad por contenedor y abre sus líneas en el archivo original.</p>
        </div>
        <div className="ll-dash-file">
          <strong>{file.name}</strong>
          <span>{formatFileSize(file.size)}</span>
          <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir explorador</button>
        </div>
      </section>

      <section className="ll-dash-metrics" aria-label="Resumen Docker Compose">
        <div className="ll-dc-metric"><MetricCard label="Líneas válidas" value={summary.lines} detail="Salida combinada" icon="file" tone="violet"/><button className="ll-dc-action" type="button" disabled={!summary.lines} aria-label="Ver líneas válidas" onClick={()=>setEditor({filters:{dcRecord:'valid'}})}/></div>
        <div className="ll-dc-metric"><MetricCard label={incomplete?'Contenedores retenidos':'Contenedores'} value={summary.containers.length} detail="Nombres observados" icon="critical" tone="purple"/><button className="ll-dc-action" type="button" disabled={!summary.containers.length} aria-label="Explorar contenedores" onClick={()=>setEditor({filters:{dcRecord:'valid'}})}/></div>
        <div className="ll-dc-metric"><MetricCard label={incomplete?'Mayor volumen retenido':'Mayor volumen'} value={top?.lines??0} detail={top?.container??'Sin datos'} icon="trend" tone="violet"/><button className="ll-dc-action" type="button" disabled={!top} aria-label="Ver contenedor con mayor volumen" onClick={()=>setEditor({container:top?.container})}/></div>
        <div className="ll-dc-metric"><MetricCard label="Pico de actividad" value={peak?.lines??0} detail={activity?number.format(activity.stepMs/1000)+' s por tramo':'Sin datos'} icon="trend" tone="orange"/><button className="ll-dc-action" type="button" disabled={!peak?.lines} aria-label="Ver pico de actividad" onClick={()=>peak&&setEditor(windowTarget(peak.time))}/></div>
      </section>
      <section className="ll-dash-panel ll-dc-panel" aria-labelledby="compose-summary">
        <div className="ll-dash-panel-heading">
          <div>
            <h2 id="compose-summary">Resumen del archivo</h2>
            <p>El archivo de Compose combina salidas. Estos recuentos no miden errores ni severidad.</p>
          </div>
        </div>
        <p className="ll-dash-note">{number.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar.</p>
        <dl className="ll-compose-range" aria-label="Intervalo del archivo en UTC">
          <ComposeTime label="Primera línea (UTC)" value={summary.firstTimestamp} />
          <ComposeTime label="Última línea (UTC)" value={summary.lastTimestamp} />
        </dl>
      </section>

      <section className="ll-dash-panel ll-dc-panel" aria-label="Actividad combinada">
        <h2>Volumen de salida por intervalo</h2><p className="ll-dc-sub">UTC · Picos de líneas, no errores. Una barra vacía no demuestra que un contenedor esté caído.</p>
        {activity&&peak?<><div className="ll-dc-chart">{activity.buckets.map(b=><button type="button" className="ll-dc-column" key={b.time} disabled={!b.lines} title={formatTime(b.time)+' UTC · '+b.lines+' líneas'} aria-label={formatTime(b.time)+' UTC · '+b.lines+' líneas'} onClick={()=>setEditor(windowTarget(b.time))}><i style={{height:b.lines/Math.max(1,peak.lines)*100+'%'}}/></button>)}</div><div className="ll-dc-axis"><time>{formatTime(activity.buckets[0].time)}</time><span>{number.format(activity.stepMs/1000)} s / tramo</span><time>{formatTime(activity.buckets.at(-1)!.time)}</time></div></>:<p className="ll-dash-empty">Sin líneas válidas con fecha.</p>}
      </section>
      <section className="ll-dash-panel ll-dc-panel" aria-labelledby="compose-containers">
        <div className="ll-dash-table-heading">
          <div>
            <h2 id="compose-containers">Actividad por contenedor</h2>
            <p>Selecciona un contenedor para abrir sus registros. Horas en UTC.</p>
          </div>
          <div className="ll-dash-controls">
            <input type="search" aria-label="Buscar contenedores" placeholder="Buscar contenedores"
              value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
          </div>
        </div>
        {incomplete && (
          <p className="ll-dash-note">
            <strong>Resumen parcial.</strong> {number.format(summary.omittedContainerLines)} líneas válidas no
            aparecen desglosadas por contenedor. Sí están incluidas en el total y se pueden consultar en el editor.
          </p>
        )}
        {displayed.length === 0 ? (
          <p className="ll-dash-empty" role="status">No hay contenedores en el resumen que coincidan.</p>
        ) : (
          <ul className="ll-compose-list">
            {displayed.map(({ container, lines, firstTimestamp, lastTimestamp }) => (
              <li key={container}>
                <button type="button" className="ll-compose-row" aria-label={'Ver registros de ' + container}
                  onClick={() => setEditor({ container })}>
                  <span className="ll-compose-name">{container}<span className="ll-dc-track"><i style={{width:lines/Math.max(1,top?.lines??0)*100+'%'}}/></span></span>
                  <span className="ll-compose-volume">
                    <strong>{number.format(lines)} {lines === 1 ? 'línea' : 'líneas'}</strong>
                    <small>{lines / summary.lines < 0.001 ? '<' + share.format(0.001) : share.format(lines / summary.lines)} del total válido</small>
                  </span>
                  <span className="ll-compose-times">
                    <span>Primera: <time dateTime={firstTimestamp}>{displayTimestamp(firstTimestamp)}</time></span>
                    <span>Última: <time dateTime={lastTimestamp}>{displayTimestamp(lastTimestamp)}</time></span>
                  </span>
                  <span className="ll-compose-arrow" aria-hidden="true">→</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pageCount > 1 && <nav className="ll-compose-pages" aria-label="Páginas de contenedores">
          <button type="button" className="ll-dash-new" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
          <span role="status">Página {number.format(page + 1)} de {number.format(pageCount)}</span>
          <button type="button" className="ll-dash-new" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>Siguiente</button>
        </nav>}
      </section>

      <section className="ll-dash-panel ll-dc-panel" aria-label="Últimas líneas">
        <h2>Últimas líneas de los contenedores</h2><p className="ll-dc-sub">Orden del archivo: contexto inmediato entre servicios sin atribuir severidad.</p>
        {summary.recent.length?<ul className="ll-dc-recent">{summary.recent.map(r=><li key={r.line}><button type="button" className="ll-dc-row" onClick={()=>setEditor({line:r.line})}><span><code>{r.container}</code><small>{displayTimestamp(r.time)} UTC</small></span><span className="ll-dc-message">{r.message||'(sin mensaje)'}</span><strong>Línea {number.format(r.line)} ›</strong></button></li>)}</ul>:<p className="ll-dash-empty">Sin registros.</p>}
      </section>
      {editor && <LogExplorer file={file} formatId={DOCKER_COMPOSE_FORMAT} format={DOCKER_COMPOSE_NAME}
        problem={null} totalRecords={summary.lines} initialContainer={editor.container} initialFilters={editor.filters} initialLine={editor.line} filterChoices={{dcWindow:editor.filters?.dcWindow&&editor.windowLabel?[{value:editor.filters.dcWindow,label:editor.windowLabel}]:[]}}
        containerSuggestions={summary.containers.map(({ container }) => container)}
        onBack={() => setEditor(null)} backLabel="Volver a Docker Compose" />}
    </DashboardLayout>
  );
}

function displayTimestamp(value: string) {
  return value.replace('T', ' ').replace(/(\.\d*?[1-9])0+Z$/u, '$1Z').replace(/\.0+Z$/u, 'Z').replace(/Z$/u, '');
}
