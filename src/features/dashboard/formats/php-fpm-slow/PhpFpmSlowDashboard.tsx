import { useState } from 'react';
import { PHP_FPM_SLOW_FORMAT, PHP_FPM_SLOW_NAME } from '../../../../core/logs/parsers/phpFpmSlowSyntax';
import type { PhpFpmSlowDashboardSummary, PhpFpmSlowRank } from '../../../../core/logs/analysis/phpFpmSlowDashboardSummary';
import type { PhpFpmSlowProcessingSummary } from '../../../../core/logs/processing/types';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './PhpFpmSlowDashboard.css';

type Props = DashboardProps & { summary: PhpFpmSlowProcessingSummary; dashboard: PhpFpmSlowDashboardSummary };
type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
type Open=(target:Target)=>void;
const number = new Intl.NumberFormat('es-ES');
const wallTime = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' });

function Ranking({ title, description, ranking, filter, open }: { title:string;description:string;ranking:PhpFpmSlowRank;filter:string;open:Open }) {
  const max=Math.max(1,...ranking.groups.map(row=>row.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <h2>{title}</h2><p className="ll-fpm-sub">{description}</p>
    {ranking.groups.length > 0 ? <ol className="ll-fpm-list">
      {ranking.groups.map(({ name, count }) => <li key={name}><button type="button" className="ll-fpm-row" onClick={event => open({trigger:event.currentTarget,filters:{[filter]:name}})} aria-label={title + ': ' + name}>
        <span><code>{name}</code><span className="ll-fpm-track"><i style={{width:count/max*100+'%'}}/></span></span><strong>{number.format(count)} &gt;</strong>
      </button></li>)}
    </ol> : <p className="ll-dash-empty">No hay datos para este desglose.</p>}
    {ranking.omitted > 0 && <p className="ll-dash-note">
      Desglose parcial: {number.format(ranking.omitted)} trazas no pudieron agruparse. Sus eventos siguen en el total.
    </p>}
  </section>;
}
type FrameRows = PhpFpmSlowDashboardSummary['diagnostics']['frames'];
type SignatureRows = PhpFpmSlowDashboardSummary['diagnostics']['signatures'];
function FrameRanking({title,description,ranking,filter,open}:{title:string;description:string;ranking:FrameRows|SignatureRows;filter:'fpmFrame'|'fpmSignature';open:Open}){
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-fpm-sub">{description}</p>
    {ranking.rows.length?<ol className="ll-fpm-list">{ranking.rows.map(row=><li key={row.key}>
      <button type="button" className="ll-fpm-row" onClick={event=>open({trigger:event.currentTarget,line:row.firstLine,filters:{[filter]:row.key}})}>
        <span>{'script' in row&&<code>{String(row.script)}</code>}<code>{row.fn}()</code><small>{row.file}:{row.sourceLine}</small></span><strong>{number.format(row.count)} &gt;</strong>
      </button></li>)}</ol>:<p className="ll-dash-empty">Sin marcos identificables.</p>}
    {!!ranking.omitted&&<p className="ll-dash-note">{number.format(ranking.omitted)} trazas fuera del ranking por límite de datos o cardinalidad.</p>}
  </section>;
}
export function PhpFpmSlowDashboard({ file, result, summary, dashboard, onNewFile }: Props) {
  const [editor,setEditor]=useState<Target|null>(null);
  const { buckets, stepMs } = dashboard.timeline;
  const d=dashboard.diagnostics;
  const peak=Math.max(1,...buckets.map(({count})=>count));
  const metrics=[
    {label:'Trazas',value:summary.events,detail:'Una por cada bloque válido',icon:'file',tone:'violet',filters:{fpmRecord:'valid'}},
    {label:'Trazas con marcos',value:d.withFrames,detail:number.format(summary.frames)+' llamadas registradas en total',icon:'critical',tone:'purple',filters:{fpmRecord:'frames'}},
    {label:'Volcados fallidos',value:summary.dumpFailures,detail:'Marcador explícito dump failed',icon:'warning',tone:'orange',filters:{fpmDump:'failed'}},
    {label:'Sin marcos',value:d.withoutFrames,detail:'No se observó ninguna llamada',icon:'trend',tone:'purple',filters:{fpmRecord:'no-frames'}},
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{PHP_FPM_SLOW_NAME}</h1>
        <p>Identifica dónde estaba PHP al superar el umbral. El log no registra su duración total ni demuestra la causa.</p></div>
      <div className="ll-dash-file ll-fpm-file"><strong>{file.name}</strong><span>PHP-FPM · {formatFileSize(file.size)}</span><span>{number.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen PHP-FPM">{metrics.map(({filters,...metric})=>
      <div className="ll-fpm-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-fpm-action" disabled={!metric.value}
        aria-label={'Ver '+metric.label} onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
    <div className="ll-fpm-panels">
      <section className="ll-dash-panel ll-fpm-wide" aria-labelledby="fpm-timeline">
        <h2 id="fpm-timeline">Trazas en el tiempo</h2>
        <p className="ll-fpm-sub">Hora del servidor, sin zona horaria. {number.format(stepMs / 3_600_000)} h por barra. Pulsa una barra para abrir el tramo exacto.</p>
        {buckets.length ? <>
          <div className="ll-fpm-chart">
            {buckets.map(({time,count})=>{const label=wallTime.format(time)+' · '+number.format(count)+' trazas';return <button key={time} type="button" title={label} aria-label={label} disabled={!count}
              onClick={event=>setEditor({trigger:event.currentTarget,filters:{fpmWindow:time+':'+(time+stepMs)},windowLabel:label})}>
              <i style={{height:count/peak*100+'%'}}/></button>;})}
          </div>
          <div className="ll-fpm-axis"><span>{wallTime.format(buckets[0].time)}</span>{buckets.length>1&&<span>{wallTime.format(buckets.at(-1)!.time)}</span>}</div>
          <details><summary>Ver datos del gráfico</summary><table className="ll-fpm-table">
            <thead><tr><th scope="col">Inicio del tramo</th><th scope="col">Trazas</th></tr></thead>
            <tbody>{buckets.map(({time,count})=><tr key={time}><th scope="row">{wallTime.format(time)}</th><td>{number.format(count)}</td></tr>)}</tbody>
          </table></details>
        </> : <p className="ll-dash-empty">No hay trazas fechadas.</p>}
      </section>
      <Ranking title="Trazas por pool" description="Pool explícito en la cabecera; no mide saturación." ranking={dashboard.pools} filter="fpmPool" open={setEditor}/>
      <Ranking title="Scripts de entrada más repetidos" description="Script indicado por script_filename; no implica que sea el punto lento." ranking={dashboard.scripts} filter="fpmScript" open={setEditor}/>
      <Ranking title="Funciones en el primer marco" description="Función observada arriba de la pila; no es tiempo acumulado." ranking={dashboard.functions} filter="fpmFunction" open={setEditor}/>
      <Ranking title="Archivos en el primer marco" description="Archivo declarado en la primera llamada." ranking={dashboard.files} filter="fpmFile" open={setEditor}/>
      <FrameRanking title="Primer marco exacto" description="Función, archivo y línea de código exactos, sin direcciones de memoria." ranking={d.frames} filter="fpmFrame" open={setEditor}/>
      <FrameRanking title="Script y primer marco" description="Combinación exacta del script de entrada y el marco observado, no una prueba de causa." ranking={d.signatures} filter="fpmSignature" open={setEditor}/>
      <section className="ll-dash-panel" aria-label="Pool y script"><h2>Pool y script</h2><p className="ll-fpm-sub">El mismo script puede aparecer en distintos pools. Agrupación del par exacto.</p>
        {d.poolScripts.rows.length?<ol className="ll-fpm-list">{d.poolScripts.rows.map(row=><li key={row.key}>
          <button type="button" className="ll-fpm-row" onClick={event=>setEditor({trigger:event.currentTarget,line:row.firstLine,filters:{fpmPool:row.pool,fpmScript:row.script}})}>
            <span><code>{row.script}</code><small>Pool {row.pool}</small></span><strong>{number.format(row.count)} &gt;</strong></button>
        </li>)}</ol>:<p className="ll-dash-empty">Sin pares identificables.</p>}
        {!!d.poolScripts.omitted&&<p className="ll-dash-note">{number.format(d.poolScripts.omitted)} trazas fuera del ranking limitado.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Contexto incompleto"><h2>Contexto incompleto</h2><p className="ll-fpm-sub">Un volcado fallido puede conservar marcos parciales. Las capturas son observaciones, no peticiones únicas ni errores HTTP.</p>
        <button type="button" className="ll-fpm-row" disabled={!d.partialFailures} onClick={event=>setEditor({trigger:event.currentTarget,filters:{fpmRecord:'partial-failure'}})}>
          <code>Volcados fallidos con marcos</code><strong>{number.format(d.partialFailures)} &gt;</strong></button>
        <button type="button" className="ll-fpm-row" disabled={!result.issues[0]} onClick={event=>setEditor({trigger:event.currentTarget,line:result.issues[0]?.lineNumber})}>
          <code>Líneas no reconocidas (abrir primera disponible)</code><strong>{number.format(result.invalidLines)} &gt;</strong></button>
      </section>
      <section className="ll-dash-panel ll-fpm-wide" aria-label="Últimas trazas"><h2>Últimas trazas del archivo</h2><p className="ll-fpm-sub">Orden físico, no orden cronológico. Cada fila abre el bloque original y muestra su contexto.</p>
        {dashboard.recent.length>0?<ol className="ll-fpm-list">{dashboard.recent.map(row=><li key={row.line}>
          <button type="button" className="ll-fpm-row ll-fpm-event" onClick={event=>setEditor({trigger:event.currentTarget,line:row.line})} aria-label={'Abrir traza en línea '+number.format(row.line)}>
            <b className={row.failed?'ll-fpm-failed':'ll-fpm-observed'}>{row.failed?'dump failed':'Traza'}</b>
            <span><code>{row.script}</code><small>{row.pool} · {row.timestamp} (hora del registro) · {number.format(row.frames)} marcos</small>
              {row.fn&&<small>Primer marco: {row.fn}() · {row.file}:{row.sourceLine}</small>}</span>
            <strong>Línea {number.format(row.line)}{row.endLine>row.line?'–'+number.format(row.endLine):''} &gt;</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">No hay trazas para mostrar.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={PHP_FPM_SLOW_FORMAT} format={PHP_FPM_SLOW_NAME} problem={null}
    totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{fpmWindow:editor.filters?.fpmWindow&&editor.windowLabel?[{value:editor.filters.fpmWindow,label:editor.windowLabel}]:[],
      fpmFrame:d.frames.rows.map(row=>({value:row.key,label:row.fn+' · '+row.file+':'+row.sourceLine})),
      fpmSignature:d.signatures.rows.map(row=>({value:row.key,label:row.script+' · '+row.fn+' · '+row.file+':'+row.sourceLine}))}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
