import { useState } from 'react';
import { TOMCAT_CATALINA_NAME, TOMCAT_LEVELS } from '../../../../core/logs/parsers/tomcatCatalina.parser';
import type { SpringBootRank } from '../../../../core/logs/analysis/springBootDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { LogProcessingResult } from '../../../../core/logs/processing/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './TomcatCatalinaDashboard.css';

type Target = { trigger: HTMLButtonElement; filters?: EditorFilterValues; line?: number; windowLabel?: string };
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', {dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});

function Ranking({title, ranking, filter, open}: {title:string; ranking:SpringBootRank; filter:string; open:(f:EditorFilterValues,t:HTMLButtonElement)=>void}) {
  const max = Math.max(1,...ranking.groups.map(g=>g.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <h2>{title}</h2><p className="ll-tc-sub">Hasta 10 grupos por eventos SEVERE. Recuento de cada grupo exacto.</p>
    {ranking.groups.length ? <ul className="ll-tc-list">{ranking.groups.map(g=><li key={g.name}>
      <button className="ll-tc-row" type="button" aria-label={'Ver errores de '+g.name+' ('+nf.format(g.count)+')'} onClick={e=>open({level:'SEVERE',[filter]:g.name},e.currentTarget)}>
        <span><code>{g.name}</code><span className="ll-tc-track"><i className="ll-tc-red" style={{width:g.count/max*100+'%'}}/></span></span><strong>{nf.format(g.count)} ›</strong>
      </button></li>)}</ul> : <p className="ll-dash-empty">Sin errores en este desglose.</p>}
    {ranking.omittedEvents>0 && <p className="ll-dash-note">{nf.format(ranking.omittedEvents)} errores fuera del límite de agrupación.</p>}
  </section>;
}

export function TomcatCatalinaDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:NonNullable<LogProcessingResult['tomcatCatalina']>}) {
  const [editor,setEditor] = useState<Target|null>(null);
  const open=(filters:EditorFilterValues, trigger:HTMLButtonElement)=>setEditor({trigger,filters});
  const metrics=[
    {label:'Eventos',value:summary.events,detail:'Cada traza cuenta una vez',icon:'file',tone:'violet',filters:{tcRecord:'valid'}},
    {label:'Errores',value:result.levelCounts.SEVERE??0,detail:'Nivel SEVERE',icon:'error',tone:'pink',filters:{level:'SEVERE'}},
    {label:'Avisos',value:result.levelCounts.WARNING??0,detail:'Nivel WARNING',icon:'warning',tone:'orange',filters:{level:'WARNING'}},
    {label:'Eventos con traza',value:summary.eventsWithTrace,detail:'Contexto Java',icon:'critical',tone:'purple',filters:{tcRecord:'trace'}},
  ] as const;
  const {loggers,exceptions,trends,tomcat}=summary.dashboard;
  const trend=trends.find(t=>t.clock==='wall');
  const peak=Math.max(1,...(trend?.buckets.map(b=>b.errors+b.warnings)??[]));
  const threads=tomcat?.threads??[];
  const latest=tomcat?.latest??[];
  const threadMax=Math.max(1,...threads.map(t=>t.severe+t.warning));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{TOMCAT_CATALINA_NAME}</h1><p>Diagnóstico JULI: hilos de ejecución, clases, excepciones y trazas del contenedor.</p></div>
      <div className="ll-dash-file ll-tc-file"><strong>{file.name}</strong><span>JULI · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen Catalina">{metrics.map(({filters,...metric})=>
      <div className="ll-tc-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-tc-action" disabled={!metric.value} aria-label={'Ver '+metric.label} onClick={e=>open(filters as EditorFilterValues,e.currentTarget)}/></div>)}</section>
    <div className="ll-tc-panels">
      <section className="ll-dash-panel ll-tc-wide" aria-label="Incidencias por tiempo"><h2>Errores y avisos en el tiempo</h2><p className="ll-tc-sub">Hora del registro (sin zona horaria). Pulsa una barra para abrir SEVERE y WARNING del intervalo.</p>
        {trend?<><div className="ll-tc-chart">{trend.buckets.map(b=><button type="button" className="ll-tc-column" key={b.time} disabled={!b.errors&&!b.warnings} title={dt.format(b.time)+': '+b.errors+' SEVERE / '+b.warnings+' WARNING'} aria-label={dt.format(b.time)+': '+b.errors+' SEVERE / '+b.warnings+' WARNING'} onClick={e=>setEditor({trigger:e.currentTarget,filters:{tcRecord:'incident',tcWindow:b.time+':'+(b.time+trend.stepMs)},windowLabel:dt.format(b.time)})}><i className="ll-tc-red" style={{height:b.errors/peak*100+'%'}}/><i className="ll-tc-orange" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
          <div className="ll-tc-axis"><time>{dt.format(trend.buckets[0].time)}</time><span>{nf.format(trend.stepMs/1000)} s / tramo</span><time>{dt.format(trend.buckets.at(-1)!.time)}</time></div><p className="ll-tc-legend"><i className="ll-tc-red"/> SEVERE <i className="ll-tc-orange"/> WARNING</p></>:<p className="ll-dash-empty">Sin incidencias con fecha.</p>}
      </section>
      <Ranking title="Clases de origen con más errores" ranking={loggers} filter="logger" open={open}/>
      <Ranking title="Excepciones más repetidas" ranking={exceptions} filter="exceptionClass" open={open}/>
      <section className="ll-dash-panel" aria-label="Hilos afectados"><h2>Hilos afectados</h2><p className="ll-tc-sub">Hilos registrados en SEVERE o WARNING, no una medida de saturación.</p>
        {threads.length?<ul className="ll-tc-list">{threads.map(t=><li key={t.name}><button className="ll-tc-row" type="button" onClick={e=>open({tcThread:t.name,tcRecord:'incident'},e.currentTarget)}><span><code>{t.name}</code><span className="ll-tc-track"><i className="ll-tc-red" style={{width:t.severe/threadMax*100+'%'}}/><i className="ll-tc-orange" style={{width:t.warning/threadMax*100+'%'}}/></span><small>{t.severe} SEVERE · {t.warning} WARNING</small></span><strong>{nf.format(t.severe+t.warning)} ›</strong></button></li>)}</ul>:<p className="ll-dash-empty">Sin hilos con incidencias.</p>}
        {!!tomcat?.omittedThreads&&<p className="ll-dash-note">{nf.format(tomcat.omittedThreads)} incidencias fuera del límite de hilos.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Niveles JULI"><h2>Niveles nativos JULI</h2><p className="ll-tc-sub">Sin reinterpretar INFO, CONFIG ni los niveles FINE como errores.</p>
        <ul className="ll-tc-list">{TOMCAT_LEVELS.map(level=><li key={level}><button type="button" className="ll-tc-row" disabled={!result.levelCounts[level]} onClick={e=>open({level},e.currentTarget)}><code>{level}</code><strong>{nf.format(result.levelCounts[level]??0)} ›</strong></button></li>)}</ul>
      </section>
      <section className="ll-dash-panel ll-tc-wide" aria-label="Últimas incidencias"><h2>Últimas incidencias</h2><p className="ll-tc-sub">Orden del archivo, clase y método, hilo, excepción y líneas físicas de cada traza.</p>
        {latest.length?<ul className="ll-tc-list">{latest.map(e=><li key={e.line}><button type="button" className="ll-tc-row ll-tc-incident" onClick={ev=>setEditor({trigger:ev.currentTarget,line:e.line})}><b className={e.level==='SEVERE'?'ll-tc-severe':'ll-tc-warning'}>{e.level}</b><span><code>{e.message}</code><small>{e.source} · {e.thread}</small><small>{e.time.replace('T',' ')}{e.exception?' · '+e.exception:''}</small></span><strong>Línea {nf.format(e.line)}{e.endLine>e.line?'–'+nf.format(e.endLine):''} ›</strong></button></li>)}</ul>:<p className="ll-dash-empty">Sin incidencias SEVERE ni WARNING.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={TOMCAT_CATALINA_NAME} problem={null} totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{tcThread:threads.map(t=>({value:t.name,label:t.name})),tcWindow:editor.filters?.tcWindow&&editor.windowLabel?[{value:editor.filters.tcWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}