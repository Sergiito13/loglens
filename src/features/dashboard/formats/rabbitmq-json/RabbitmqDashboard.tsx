import { useState } from 'react';
import { RABBITMQ_JSON_NAME } from '../../../../core/logs/parsers/rabbitmqJson.parser';
import type { RabbitmqGroup, RabbitmqSummary } from '../../../../core/logs/analysis/rabbitmqJsonSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './RabbitmqDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const periods=[['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h'],['lastWeek','7 días']] as const;

function Ranking({title,description,groups,filter,omitted=0,open}:{title:string;description:string;groups:RabbitmqGroup[];filter:string;omitted?:number;open:(f:EditorFilterValues,t:HTMLButtonElement)=>void}){
  const max=Math.max(1,...groups.map(g=>g.count));
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-rmq-sub">{description}</p>
    {groups.length?<ul className="ll-rmq-list">{groups.map(g=><li className="ll-rmq-group" key={g.name}>
      <button type="button" className="ll-rmq-row" onClick={e=>open({[filter]:g.name},e.currentTarget)}><span><code>{g.name}</code><span className="ll-rmq-track"><i className="ll-rmq-error" style={{width:g.errors/max*100+'%'}}/><i className="ll-rmq-other" style={{width:(g.count-g.errors)/max*100+'%'}}/></span></span><strong>{nf.format(g.count)} ›</strong></button>
      {filter!=='rabbitLevel'&&<button type="button" disabled={!g.errors} className="ll-rmq-error-count" aria-label={'Ver errores de '+g.name} onClick={e=>open({[filter]:g.name,rabbitLevel:'@rabbit-errors'},e.currentTarget)}>{nf.format(g.errors)}</button>}
    </li>)}</ul>:<p className="ll-dash-empty">Sin datos registrados.</p>}
    {!!omitted&&<p className="ll-dash-note">{nf.format(omitted)} eventos fuera del límite; incluidos en totales.</p>}
  </section>;
}

export function RabbitmqDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:RabbitmqSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const [period,setPeriod]=useState<(typeof periods)[number][0]>('all');
  const open=(filters:EditorFilterValues,trigger:HTMLButtonElement)=>setEditor({trigger,filters});
  const metrics=[
    {label:'Eventos',value:summary.events,detail:'Registros válidos',icon:'file',tone:'violet',filters:{rabbitRecord:'valid'}},
    {label:'Avisos',value:summary.warnings,detail:'WARNING explícito',icon:'warning',tone:'orange',filters:{rabbitLevel:'WARNING'}},
    {label:'Errores',value:summary.errors,detail:'ERROR y críticos explícitos',icon:'error',tone:'pink',filters:{rabbitLevel:'@rabbit-errors'}},
    {label:'Errores de conexión',value:summary.connectionErrors,detail:'Dominio rabbitmq.connection',icon:'critical',tone:'purple',filters:{rabbitDomain:'rabbitmq.connection',rabbitLevel:'@rabbit-errors'}},
  ] as const;
  const series=result.temporal?.[period];
  const buckets=series?.buckets??[];
  const step=series?.stepMs??1000;
  const start=buckets[0]?.time??0;
  const span=buckets.length?(buckets.at(-1)!.time-start+step):0;
  const width=Math.max(step,Math.ceil(span/step/64)*step);
  const graph=Array.from({length:Math.ceil(span/width)},(_,i)=>({start:start+i*width,end:start+(i+1)*width,errors:0,warnings:0}));
  for(const b of buckets){
    const row=graph[Math.floor((b.time-start)/width)];
    row.errors+=b.counts.error+b.counts.critical;row.warnings+=b.counts.warn;
  }
  const peak=Math.max(1,...graph.map(b=>b.errors+b.warnings));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{RABBITMQ_JSON_NAME}</h1><p>Diagnóstico del broker: conexiones, canales, dominios y procesos Erlang originales.</p></div>
      <div className="ll-dash-file ll-rmq-file"><strong>{file.name}</strong><span>JSON estructurado · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen RabbitMQ">{metrics.map(({filters,...metric})=>
      <div className="ll-rmq-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-rmq-action" disabled={!metric.value} aria-label={'Ver '+metric.label} onClick={e=>open(filters as EditorFilterValues,e.currentTarget)}/></div>)}</section>
    <div className="ll-rmq-panels">
      <section className="ll-dash-panel ll-rmq-wide" aria-label="Incidencias UTC"><div className="ll-rmq-heading"><h2>Incidencias del broker</h2><div className="ll-rmq-periods">{periods.map(([id,label])=><button type="button" key={id} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div></div><p className="ll-rmq-sub">Errores y avisos explícitos en UTC. Incluye los intervalos sin incidencias.</p>
        {graph.some(b=>b.errors+b.warnings>0)?<><div className="ll-rmq-chart">{graph.map(b=><button type="button" className="ll-rmq-column" disabled={!b.errors&&!b.warnings} key={b.start} title={dt.format(b.start)+' – '+dt.format(b.end)+' UTC: '+b.errors+' errores / '+b.warnings+' avisos'} aria-label={dt.format(b.start)+' – '+dt.format(b.end)+' UTC: '+b.errors+' errores / '+b.warnings+' avisos'} onClick={e=>setEditor({trigger:e.currentTarget,filters:{rabbitRecord:'incident',rabbitWindow:b.start+':'+b.end},windowLabel:dt.format(b.start)+' – '+dt.format(b.end)+' UTC'})}><i className="ll-rmq-error" style={{height:b.errors/peak*100+'%'}}/><i className="ll-rmq-warning" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
          <div className="ll-rmq-axis"><time>{dt.format(graph[0].start)}</time><span>{nf.format(width/1000)} s / tramo · UTC</span><time>{dt.format(graph.at(-1)!.end)}</time></div><p className="ll-rmq-legend"><i className="ll-rmq-error"/>Errores <i className="ll-rmq-warning"/>Avisos</p></>:<p className="ll-dash-empty">Sin incidencias en este periodo.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Conexiones y canales"><h2>Conexiones y canales</h2><p className="ll-rmq-sub">Errores con dominio explícito. No indica el número de conexiones abiertas ni las colas activas.</p>
        <div className="ll-rmq-cards">{([{domain:'rabbitmq.connection',label:'Conexiones',count:summary.connectionErrors},{domain:'rabbitmq.channel',label:'Canales',count:summary.channelErrors}] as const).map(x=><button type="button" key={x.domain} disabled={!x.count} onClick={e=>open({rabbitDomain:x.domain,rabbitLevel:'@rabbit-errors'},e.currentTarget)}><small>{x.label}</small><strong>{nf.format(x.count)}</strong><code>{x.domain}</code></button>)}</div>
        <button type="button" className="ll-rmq-row" disabled={!summary.missingDomains} onClick={e=>open({rabbitRecord:'missing-domain'},e.currentTarget)}><code>Eventos sin dominio registrado</code><strong>{nf.format(summary.missingDomains)} ›</strong></button>
      </section>
      <Ranking title="Severidades" description="Gravedad nativa; no inferida a partir del mensaje." groups={summary.levels} filter="rabbitLevel" open={open}/>
      <Ranking title="Dominios" description="Hasta 12 dominios originales ordenados por errores y volumen." groups={summary.domains} filter="rabbitDomain" omitted={summary.omittedDomains} open={open}/>
      <Ranking title="Procesos Erlang" description="PID del broker, no del sistema operativo; botón rosa abre solo errores." groups={summary.processes} filter="rabbitPid" omitted={summary.omittedProcesses} open={open}/>
      <Ranking title="Módulos Erlang" description="Módulo explícito de MFA, si el registro lo incluye." groups={summary.modules} filter="rabbitModule" omitted={summary.omittedModules} open={open}/>
      <section className="ll-dash-panel" aria-label="Leyenda"><h2>Cómo leer los rankings</h2><p className="ll-rmq-sub">Las barras comparan el volumen de grupos registrados, no el estado de salud actual. Un dominio sin eventos puede no estar incluido en la exportación.</p><p className="ll-rmq-legend"><i className="ll-rmq-error"/>Errores <i className="ll-rmq-other"/>Resto de eventos</p></section>
      <section className="ll-dash-panel ll-rmq-wide" aria-label="Últimos errores"><h2>Últimos errores</h2><p className="ll-rmq-sub">Orden UTC normalizado; PID, dominio y módulo registrados. Abre la línea física original.</p>
        {summary.latestErrors.length?<ol className="ll-rmq-list">{summary.latestErrors.map(error=><li key={error.line}><button type="button" className="ll-rmq-row ll-rmq-event" onClick={e=>setEditor({trigger:e.currentTarget,line:error.line})}><b>{error.level}</b><span><code>{error.message}</code><small>{error.timestamp} · {error.pid}{error.domain?' · '+error.domain:''}{error.module?' · '+error.module:''}</small></span><strong>Línea {nf.format(error.line)} ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">No hay errores registrados.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={RABBITMQ_JSON_NAME} problem={null} totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{rabbitModule:summary.modules.map(g=>({value:g.name,label:g.name})),rabbitWindow:editor.filters?.rabbitWindow&&editor.windowLabel?[{value:editor.filters.rabbitWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}