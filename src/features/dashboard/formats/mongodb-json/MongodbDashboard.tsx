import { useState } from 'react';
import { MONGODB_JSON_NAME } from '../../../../core/logs/parsers/mongodbJson.parser';
import type { MongoGroup, MongoSummary } from '../../../../core/logs/analysis/mongodbJsonSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './MongodbDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues };
type Open = (target: Target) => void;
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const fmt = (n: number | undefined) => n === undefined ? 'N/D' : nf.format(n);

function Rank({ title, detail, tag, groups, filter, base, open, omitted=0, missing=0, showErrors=false }: {
  title:string;detail:string;tag:string;groups:MongoGroup[];filter:string;base?:EditorFilterValues;open:Open;
  omitted?:number;missing?:number;showErrors?:boolean;
}) {
  const max=Math.max(1,...groups.map(g=>g.count));
  const renderGroup=(group:MongoGroup)=><li key={group.name}>
    <button type="button" className={'ll-mongo-row'+(filter==='level'?' ll-mongo-level-'+group.name:'')} onClick={event=>open({trigger:event.currentTarget,filters:{...base,[filter]:group.name}})}>
      <span className="ll-mongo-row-body"><code>{group.name}</code><span className="ll-mongo-track"><i style={{width:group.count/max*100+'%'}}/></span></span>
      <span className="ll-mongo-amount"><strong>{nf.format(group.count)}</strong>{showErrors&&<small>{nf.format(group.errors)} errores</small>}</span><span aria-hidden="true">›</span>
    </button></li>;
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-mongo-heading"><div><h2>{title}</h2><p>{detail}</p></div><span>{tag}</span></div>
    {groups.length?<><ol className="ll-mongo-list">{groups.slice(0,6).map(renderGroup)}</ol>
      {groups.length>6&&<details className="ll-mongo-more"><summary>Ver {nf.format(groups.length-6)} grupos más</summary><ol className="ll-mongo-list">{groups.slice(6).map(renderGroup)}</ol></details>}
    </>:<p className="ll-dash-empty">No hay registros con este dato.</p>}
    {(omitted>0||missing>0)&&<p className="ll-dash-note">{missing>0?nf.format(missing)+' sin este dato. ':''}{omitted>0?nf.format(omitted)+' fuera del límite de agrupación.':''}</p>}
  </section>;
}

export function MongodbDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: MongoSummary }) {
  const [editor,setEditor]=useState<Target|null>(null);
  const metrics=[
    {label:'Eventos',value:summary.events,detail:'Registros JSON válidos',icon:'file',tone:'violet',filters:{mongoRecord:'valid'}},
    {label:'Errores',value:summary.errors,detail:'Severidades E y F',icon:'error',tone:'pink',filters:{level:'@mongo-errors'}},
    {label:'Avisos',value:summary.warnings,detail:'Severidad W',icon:'warning',tone:'orange',filters:{level:'WARNING'}},
    {label:'Consultas lentas',value:summary.slowQueries,detail:'Marcadas por MongoDB',icon:'trend',tone:'purple',filters:{slowQuery:'true'}},
  ] as const;
  const max=summary.slowMaxMs||1;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{MONGODB_JSON_NAME}</h1>
      <p>Diagnóstico de consultas, planes de ejecución, componentes y errores estructurados del servidor.</p></div>
      <div className="ll-dash-file ll-mongo-file"><strong>{file.name}</strong><span>JSON estructurado · {formatFileSize(file.size)}</span>
        {result.invalidLines>0&&<span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics" aria-label="Resumen de MongoDB">
      {metrics.map(({filters,...metric})=><div className="ll-mongo-metric" key={metric.label}><MetricCard {...metric}/>
        <button type="button" className="ll-mongo-metric-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'}
          onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}
    </section>
    <div className="ll-mongo-panels">
      <section className="ll-dash-panel ll-mongo-wide" aria-label="Consultas lentas observadas">
        <div className="ll-mongo-heading"><div><h2>Consultas lentas observadas</h2><p>Solo mensajes «Slow query»; MongoDB decide qué operaciones registra. No representa todas las consultas.</p></div><span>RENDIMIENTO</span></div>
        <div className="ll-mongo-timing">
          <button type="button" className="ll-mongo-timing-card" disabled={!summary.timedSlowQueries}
            onClick={event=>setEditor({trigger:event.currentTarget,filters:{mongoRecord:'timed'}})}>
            <small>Con duración registrada</small><strong>{nf.format(summary.timedSlowQueries)} / {nf.format(summary.slowQueries)}</strong><span>Ver registros medidos ›</span>
          </button>
          <button type="button" className="ll-mongo-timing-card" disabled={summary.slowP95Ms===null}
            onClick={event=>setEditor({trigger:event.currentTarget,filters:{mongoRecord:'timed'}})}>
            <small>P95 estimado</small><strong>{summary.slowP95Ms===null?'—':nf.format(summary.slowP95Ms)+' ms'}</strong><span>Muestras de duración ›</span>
          </button>
          <button type="button" className="ll-mongo-timing-card" disabled={!summary.slowest.length}
            onClick={event=>setEditor({trigger:event.currentTarget,line:summary.slowest[0]?.line})}>
            <small>Mayor duración registrada</small><strong>{summary.slowMaxMs===null?'—':nf.format(summary.slowMaxMs)+' ms'}</strong><span>Abrir consulta original ›</span>
          </button>
        </div>
      </section>
      <Rank title="Namespaces con consultas lentas" detail="Colecciones declaradas por MongoDB; hasta 10 grupos." tag="NAMESPACE"
        groups={summary.slowNamespaces} filter="namespace" base={{slowQuery:'true'}} open={setEditor} omitted={summary.omittedNamespaces} missing={summary.missingNamespaces}/>
      <Rank title="Planes de ejecución registrados" detail="Plan completo declarado para las consultas lentas." tag="PLAN SUMMARY"
        groups={summary.slowPlans} filter="planSummary" base={{slowQuery:'true'}} open={setEditor} omitted={summary.omittedPlans} missing={summary.missingPlans}/>
      <section className="ll-dash-panel ll-mongo-wide" aria-label="Consultas con mayor duración">
        <div className="ll-mongo-heading"><div><h2>Consultas con mayor duración</h2><p>Plan, documentos y claves examinados y resultados devueltos, cuando existen. N/D significa ausente.</p></div><span>TOP 10 · ms</span></div>
        {summary.slowest.length?<ol className="ll-mongo-list">{summary.slowest.map(query=><li key={query.line}>
          <button type="button" className="ll-mongo-query" onClick={event=>setEditor({trigger:event.currentTarget,line:query.line})}>
            <span className="ll-mongo-row-body"><code>{query.namespace??query.context}</code><small>{query.plan??'Plan no registrado'} · Línea {nf.format(query.line)}</small><span className="ll-mongo-track"><i style={{width:query.durationMs/max*100+'%'}}/></span></span>
            <span className="ll-mongo-query-stats"><span><small>Docs.</small><strong>{fmt(query.docsExamined)}</strong></span><span><small>Claves</small><strong>{fmt(query.keysExamined)}</strong></span><span><small>Devueltos</small><strong>{fmt(query.returned)}</strong></span></span>
            <strong className="ll-mongo-duration">{nf.format(query.durationMs)} ms ›</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">No hay consultas con duración válida registrada.</p>}
      </section>
      <Rank title="Componentes" detail="Hasta 12, ordenados por errores y volumen." tag="COMPONENTE" groups={summary.components}
        filter="component" open={setEditor} omitted={summary.omittedComponents} showErrors/>
      <Rank title="ID de eventos de error" detail="Identificadores nativos E/F más repetidos." tag="EVENT ID" groups={summary.errorIds}
        filter="eventId" base={{level:'@mongo-errors'}} open={setEditor} omitted={summary.omittedErrorIds}/>
      <Rank title="Contextos" detail="Hasta 12 contextos originales por errores y volumen." tag="CONTEXTOS" groups={summary.contexts}
        filter="context" open={setEditor} omitted={summary.omittedContexts} missing={summary.missingContexts} showErrors/>
      <Rank title="Severidades" detail="Niveles registrados sin inferir por el mensaje." tag="NIVELES" groups={summary.levels}
        filter="level" open={setEditor}/>
      <section className="ll-dash-panel ll-mongo-wide" aria-label="Últimos errores">
        <div className="ll-mongo-heading"><div><h2>Últimos errores</h2><p>Ordenados por fecha UTC; abrir línea original.</p></div><span>ÚLTIMOS 10</span></div>
        {summary.latestErrors.length?<ol className="ll-mongo-list">{summary.latestErrors.map(error=><li key={error.line}>
          <button type="button" className="ll-mongo-event" onClick={event=>setEditor({trigger:event.currentTarget,line:error.line})}>
            <span className={'ll-mongo-chip ll-mongo-chip-'+error.level}>{error.level}</span><span className="ll-mongo-event-message"><code>{error.message}</code><small>{dt.format(Date.parse(error.timestamp))} UTC</small></span><strong>Línea {nf.format(error.line)} ›</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">No hay errores registrados.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={MONGODB_JSON_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}