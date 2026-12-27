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

type Target = { trigger: HTMLButtonElement; filters?: EditorFilterValues; line?: number; windowLabel?: string };
type Open = (target: Target) => void;
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', {dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const levels = [
  ['emerg','0 · Emergencia'],['alert','1 · Alerta'],['crit','2 · Crítico'],['error','3 · Error'],
  ['warn','4 · Aviso'],['notice','5 · Notificación'],['info','6 · Información'],['debug','7 · Depuración'],['unknown','Sin prioridad'],
] as const;

function Groups({title,detail,summary,filter,onOpen}:{
  title:string;detail:string;summary:JournalGroupSummary;filter:'service'|'bootId'|'hostname';onOpen:Open;
}) {
  const max=Math.max(1,...summary.groups.map(g=>g.events));
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-sdj-heading"><div><h2>{title}</h2><p>{detail}</p></div><span>TOP 10</span></div>
    {summary.groups.length?<ol className="ll-sdj-list">{summary.groups.map(g=><li className="ll-sdj-group" key={g.key}>
      <button type="button" className="ll-sdj-row" onClick={e=>onOpen({trigger:e.currentTarget,filters:{[filter]:g.key}})}>
        <span className="ll-sdj-body"><code>{g.key}</code><span className="ll-sdj-track">
          <i className="ll-sdj-error" style={{width:g.errors/max*100+'%'}}/>
          <i className="ll-sdj-warning" style={{width:g.warnings/max*100+'%'}}/>
          <i className="ll-sdj-other" style={{width:(g.events-g.errors-g.warnings)/max*100+'%'}}/>
        </span></span><strong>{nf.format(g.events)}</strong>
      </button>
      <button type="button" className="ll-sdj-count ll-sdj-count-error" disabled={!g.errors} aria-label={'Ver errores de '+g.key}
        onClick={e=>onOpen({trigger:e.currentTarget,filters:{[filter]:g.key,level:SYSTEMD_JOURNAL_ERROR_FILTER}})}>{g.errors}</button>
      <button type="button" className="ll-sdj-count ll-sdj-count-warning" disabled={!g.warnings} aria-label={'Ver avisos de '+g.key}
        onClick={e=>onOpen({trigger:e.currentTarget,filters:{[filter]:g.key,level:'warn'}})}>{g.warnings}</button>
    </li>)}</ol>:<p className="ll-dash-empty">No hay grupos para mostrar.</p>}
    {summary.groups.length>0&&<p className="ll-sdj-legend"><span><i className="ll-sdj-error"/>Errores</span><span><i className="ll-sdj-warning"/>Avisos</span><span><i className="ll-sdj-other"/>Resto</span></p>}
    {summary.ungroupedEvents>0&&<p className="ll-dash-note">{nf.format(summary.ungroupedEvents)} eventos sin grupo utilizable.</p>}
    {summary.omittedEvents>0&&<p className="ll-dash-note">{nf.format(summary.omittedEvents)} eventos fuera del límite; incluidos en totales.</p>}
  </section>;
}

export function SystemdJournalDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:SystemdJournalDashboardSummary}) {
  const [editor,setEditor]=useState<Target|null>(null);
  const metrics=[
    {label:'Eventos',value:result.parsedLines,detail:'Registros válidos',icon:'file',tone:'violet',filters:{journalRecord:'valid'}},
    {label:'Errores',value:summary.errors,detail:'Prioridades syslog 0-3',icon:'error',tone:'pink',filters:{level:SYSTEMD_JOURNAL_ERROR_FILTER}},
    {label:'Avisos',value:summary.warnings,detail:'Prioridad syslog 4',icon:'warning',tone:'orange',filters:{level:'warn'}},
    {label:'Sin prioridad',value:summary.unknown,detail:'No se presume severidad',icon:'critical',tone:'purple',filters:{level:'unknown'}},
  ] as const;
  const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors+b.warnings)??[]));
  const openWindow=(trigger:HTMLButtonElement,time:number)=>setEditor({trigger,filters:{journalWindow:time+':'+(time+summary.trend!.stepMs)},windowLabel:dt.format(time)+' UTC'});
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{SYSTEMD_JOURNAL_NAME}</h1>
      <p>Diagnóstico de servicios, prioridades nativas y eventos por arranque del sistema.</p></div>
      <div className="ll-dash-file ll-sdj-file"><strong>{file.name}</strong><span>journalctl · {formatFileSize(file.size)}</span>
        {result.invalidLines>0&&<span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics" aria-label="Resumen de systemd Journal">
      {metrics.map(({filters,...metric})=><div className="ll-sdj-metric" key={metric.label}><MetricCard {...metric}/>
        <button className="ll-sdj-action" type="button" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'}
          onClick={e=>setEditor({trigger:e.currentTarget,filters:filters as EditorFilterValues})}/></div>)}
    </section>
    <div className="ll-sdj-panels">
      <section className="ll-dash-panel ll-sdj-wide" aria-label="Incidencias en el tiempo">
        <div className="ll-sdj-heading"><div><h2>Errores y avisos en el tiempo</h2><p>Selecciona un tramo para ver las incidencias originales. Fecha real UTC.</p></div><span>UTC</span></div>
        {summary.trend?<><div className="ll-sdj-chart">{summary.trend.buckets.map(b=>
          <button type="button" key={b.time} disabled={!b.errors&&!b.warnings} className="ll-sdj-column"
            title={dt.format(b.time)+': '+b.errors+' errores / '+b.warnings+' avisos'}
            aria-label={dt.format(b.time)+': '+b.errors+' errores / '+b.warnings+' avisos'}
            onClick={e=>openWindow(e.currentTarget,b.time)}><i className="ll-sdj-error" style={{height:b.errors/peak*100+'%'}}/>
            <i className="ll-sdj-warning" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
          <div className="ll-sdj-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div>
          <p className="ll-sdj-legend"><span><i className="ll-sdj-error"/>Errores</span><span><i className="ll-sdj-warning"/>Avisos</span></p><details className="ll-journal-details"><summary>Ver datos del gráfico</summary><ul className="ll-sdj-list">{summary.trend.buckets.filter(b=>b.errors||b.warnings).map(b=>
            <li key={b.time}><button type="button" className="ll-sdj-row" onClick={e=>openWindow(e.currentTarget,b.time)}><span>{dt.format(b.time)} UTC</span><strong>{b.errors} errores · {b.warnings} avisos</strong></button></li>)}</ul></details></>:<p className="ll-dash-empty">No hay errores ni avisos con fecha.</p>}
      </section>
      <Groups title="Servicios por incidencias" detail="Agrupación por unidad, identificador o kernel; orden por errores." summary={summary.services} filter="service" onOpen={setEditor}/>
      <section className="ll-dash-panel" aria-label="Prioridades nativas">
        <div className="ll-sdj-heading"><div><h2>Prioridades nativas</h2><p>Clasificación syslog 0-7; no inferida a partir del mensaje.</p></div><span>PRIORITY</span></div>
        <ol className="ll-sdj-list">{levels.map(([level,label],i)=><li key={level}><button type="button" className="ll-sdj-row"
          disabled={!summary.priorities[level]} onClick={e=>setEditor({trigger:e.currentTarget,filters:{level}})}>
          <span className="ll-sdj-body"><code>{label}</code><span className="ll-sdj-track"><i className={i<4?'ll-sdj-error':i===4?'ll-sdj-warning':'ll-sdj-other'}
            style={{width:summary.priorities[level]/Math.max(1,result.parsedLines)*100+'%'}}/></span></span><strong>{nf.format(summary.priorities[level])}</strong>
        </button></li>)}</ol>
      </section>
      <Groups title="Arranques registrados" detail="ID de arranque original; no implica que se observó un reinicio." summary={summary.boots} filter="bootId" onOpen={setEditor}/>
      <Groups title="Hosts registrados" detail="Origen declarado en _HOSTNAME; eventos, errores y avisos." summary={summary.hosts} filter="hostname" onOpen={setEditor}/>
      <section className="ll-dash-panel ll-sdj-wide" aria-label="Últimos errores">
        <div className="ll-sdj-heading"><div><h2>Errores más recientes</h2><p>Abre cada evento en su línea original y consulta el contexto.</p></div><span>ÚLTIMOS 6</span></div>
        {summary.recentErrors.length?<ol className="ll-sdj-list">{summary.recentErrors.map(({line,time,service,message})=><li key={line}>
          <button type="button" className="ll-sdj-row" onClick={e=>setEditor({trigger:e.currentTarget,line})}>
            <span className="ll-sdj-body"><code>{message||'Mensaje no disponible'}</code><small>{dt.format(time)} UTC · {service}</small></span><strong>Línea {nf.format(line)} ›</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">Este archivo no contiene errores con fecha.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={SYSTEMD_JOURNAL_FORMAT} format={SYSTEMD_JOURNAL_NAME} problem={null} totalRecords={result.parsedLines}
    initialLine={editor.line} initialFilters={editor.filters} filterChoices={{journalWindow:editor.filters?.journalWindow&&editor.windowLabel?[{value:editor.filters.journalWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}