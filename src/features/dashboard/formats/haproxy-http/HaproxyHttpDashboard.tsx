import { useState } from 'react';
import { HAPROXY_HTTP_NAME } from '../../../../core/logs/parsers/haproxyHttp.parser';
import { HAPROXY_PHASES, type HaproxyGroup, type HaproxyHttpSummary, type HaproxyServerGroup } from '../../../../core/logs/analysis/haproxyHttpSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './HaproxyHttpDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const phases={requestMs:'Recepción TR',queueMs:'Cola Tw',connectMs:'Conexión Tc',responseMs:'Respuesta Tr',activeMs:'Tiempo activo Ta'};
function ms(value:number|null){return value===null?'Sin dato':nf.format(value)+' ms';}

function Ranking<T extends HaproxyGroup>({title,groups,open,omitted,detail}:{
 title:string;groups:T[];omitted:number;open(group:T,trigger:HTMLButtonElement,status?:string):void;detail?:(g:T)=>string;
}){
 const max=Math.max(1,...groups.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}><div className="ll-hpx-heading"><div><h2>{title}</h2><p>Ordenados por HTTP 5xx y volumen de peticiones.</p></div><span>TOP 12</span></div>
   {groups.length?<ol className="ll-hpx-list">{groups.map(g=><li className="ll-hpx-group" key={g.name}>
     <button type="button" className="ll-hpx-row" onClick={e=>open(g,e.currentTarget)}><span className="ll-hpx-body"><code>{g.name}</code><span className="ll-hpx-track"><i className="ll-hpx-error" style={{width:g.server5xx/max*100+'%'}}/><i className="ll-hpx-warning" style={{width:g.client4xx/max*100+'%'}}/><i className="ll-hpx-other" style={{width:(g.count-g.server5xx-g.client4xx)/max*100+'%'}}/></span>{detail&&<small>{detail(g)}</small>}</span><strong>{nf.format(g.count)}</strong></button>
     <button type="button" className="ll-hpx-count ll-hpx-count-error" disabled={!g.server5xx} aria-label={'Ver 5xx de '+g.name} onClick={e=>open(g,e.currentTarget,'5xx')}>{g.server5xx}</button>
     <button type="button" className="ll-hpx-count ll-hpx-count-warning" disabled={!g.client4xx} aria-label={'Ver 4xx de '+g.name} onClick={e=>open(g,e.currentTarget,'4xx')}>{g.client4xx}</button>
   </li>)}</ol>:<p className="ll-dash-empty">Sin registros.</p>}
   <p className="ll-hpx-legend"><span><i className="ll-hpx-error"/>5xx</span><span><i className="ll-hpx-warning"/>4xx</span><span><i className="ll-hpx-other"/>Resto</span></p>
   {omitted>0&&<p className="ll-dash-note">{nf.format(omitted)} registros fuera del límite; incluidos en totales.</p>}
 </section>;
}
function serverDetail(g:HaproxyServerGroup){return 'Cola servidor máx. '+nf.format(g.maxServerQueue)+' · backend máx. '+nf.format(g.maxBackendQueue)+' · p95 Ta '+ms(g.p95MsUpperBound);}

export function HaproxyHttpDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:HaproxyHttpSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const metrics=[
   {label:'Peticiones',value:summary.requests,detail:'Registros válidos',icon:'file',tone:'violet',filters:{haproxyRecord:'valid'}},
   {label:'HTTP 4xx',value:summary.client4xx,detail:'Respuesta al cliente',icon:'warning',tone:'orange',filters:{haproxyStatus:'4xx'}},
   {label:'HTTP 5xx',value:summary.server5xx,detail:'Respuesta al cliente',icon:'error',tone:'pink',filters:{haproxyStatus:'5xx'}},
   {label:'Con cola',value:summary.queued,detail:'Espera o colas registradas',icon:'trend',tone:'purple',filters:{haproxyRecord:'queued'}},
 ] as const;
 const max=Math.max(1,...HAPROXY_PHASES.map(p=>summary.phases[p].p95MsUpperBound??0));
 const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors+b.warnings)??[]));
 const open=(id:string)=>(g:HaproxyGroup,trigger:HTMLButtonElement,status?:string)=>setEditor({trigger,filters:{[id]:g.name,...(status?{haproxyStatus:status}:{})}});
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{HAPROXY_HTTP_NAME}</h1><p>Diagnóstico de colas, fases HTTP, backends, servidores y terminación nativa.</p></div><div className="ll-dash-file ll-hpx-file"><strong>{file.name}</strong><span>httplog · {formatFileSize(file.size)}</span>{result.invalidLines>0&&<span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen HAProxy HTTP">{metrics.map(({filters,...metric})=>
     <div key={metric.label} className="ll-hpx-metric"><MetricCard {...metric}/><button type="button" className="ll-hpx-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
   <div className="ll-hpx-panels">
     <section className="ll-dash-panel ll-hpx-wide" aria-label="Tiempos por fase"><div className="ll-hpx-heading"><div><h2>Tiempos por fase</h2><p>p95 estimado por fase, no se suman percentiles. -1 no medido y +Ta parcial no cuentan como muestras completas.</p></div><span>TR / TW / TC / TR / TA</span></div>
       <ol className="ll-hpx-list">{HAPROXY_PHASES.map(phase=>{const g=summary.phases[phase];return <li key={phase}><button type="button" className="ll-hpx-row" disabled={!g.samples} onClick={e=>setEditor({trigger:e.currentTarget,filters:{haproxyPhase:phase}})}>
         <span className="ll-hpx-body"><code>{phases[phase]}</code><span className="ll-hpx-track"><i className="ll-hpx-other" style={{width:(g.p95MsUpperBound??0)/max*100+'%'}}/></span><small>{nf.format(g.samples)} muestras · máx. {ms(g.maxMs)}</small></span><strong>{ms(g.p95MsUpperBound)} ›</strong></button></li>;})}</ol>
       <div className="ll-hpx-flags">{([{label:'Con reintento',value:summary.retried,filters:{haproxyRecord:'retried'}},{label:'Sin respuesta 000',value:summary.noResponse,filters:{haproxyStatus:'0'}},{label:'Ta parcial (+)',value:summary.partialActive,filters:{haproxyRecord:'partial'}}] as const).map(g=><button type="button" key={g.label} disabled={!g.value} onClick={e=>setEditor({trigger:e.currentTarget,filters:g.filters as EditorFilterValues})}><small>{g.label}</small><strong>{nf.format(g.value)}</strong></button>)}</div>
     </section>
     <section className="ll-dash-panel ll-hpx-wide" aria-label="Actividad HTTP"><div className="ll-hpx-heading"><div><h2>Actividad HTTP</h2><p>Hora del servidor (sin zona horaria). Picos de 4xx y 5xx; no se presupone UTC.</p></div><span>HORA DEL SERVIDOR</span></div>
       {summary.trend?<><div className="ll-hpx-chart">{summary.trend.buckets.map(b=>
         <button type="button" className="ll-hpx-column" disabled={!b.errors&&!b.warnings} key={b.time} title={dt.format(b.time)+': '+b.errors+' 5xx / '+b.warnings+' 4xx'} aria-label={dt.format(b.time)+': '+b.errors+' 5xx / '+b.warnings+' 4xx'} onClick={e=>setEditor({trigger:e.currentTarget,filters:{haproxyWindow:b.time+':'+(b.time+summary.trend!.stepMs)},windowLabel:dt.format(b.time)+' (servidor)'})}><i className="ll-hpx-error" style={{height:b.errors/peak*100+'%'}}/><i className="ll-hpx-warning" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
         <div className="ll-hpx-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div><p className="ll-hpx-legend"><span><i className="ll-hpx-error"/>5xx</span><span><i className="ll-hpx-warning"/>4xx</span></p></>:<p className="ll-dash-empty">Sin incidencias HTTP con fecha.</p>}
     </section>
     <Ranking title="Backends" groups={summary.backends} omitted={summary.omitted.backends} open={open('haproxyBackend')}/>
     <Ranking title="Servidores por backend" groups={summary.servers} omitted={summary.omitted.servers} detail={serverDetail} open={(g,trigger,status)=>setEditor({trigger,filters:{haproxyBackend:g.backend,haproxyServer:g.server,...(status?{haproxyStatus:status}:{})}})}/>
     <Ranking title="Frontends" groups={summary.frontends} omitted={summary.omitted.frontends} open={open('haproxyFrontend')}/>
     <Ranking title="Estados de terminación" groups={summary.terminations} omitted={summary.omitted.terminations} open={open('haproxyTermination')}/>
     <section className="ll-dash-panel" aria-label="Estados HTTP"><div className="ll-hpx-heading"><div><h2>Estados HTTP</h2><p>Código exacto, 000 indica ausencia de respuesta HTTP.</p></div><span>HTTP</span></div>
       <ol className="ll-hpx-list">{Object.entries(summary.statuses).map(([status,count])=><li key={status}><button type="button" className="ll-hpx-row" onClick={e=>setEditor({trigger:e.currentTarget,filters:{haproxyStatus:status}})}><code>{status==='0'?'000 · sin respuesta':status}</code><strong>{nf.format(count)} ›</strong></button></li>)}</ol>
     </section>
     <section className="ll-dash-panel" aria-label="Últimas respuestas 4xx/5xx"><div className="ll-hpx-heading"><div><h2>Últimas respuestas 4xx/5xx</h2><p>Orden del archivo, acceso a línea exacta.</p></div><span>ÚLTIMAS 10</span></div>
       {summary.latestFailures.length?<ol className="ll-hpx-list">{summary.latestFailures.map(g=><li key={g.line}><button type="button" className="ll-hpx-row" onClick={e=>setEditor({trigger:e.currentTarget,line:g.line})}><span className="ll-hpx-body"><code>{g.status} · {g.message}</code><small>{g.backend}/{g.server} · {g.termination} · {g.timestamp}</small></span><strong>Línea {nf.format(g.line)} ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin respuestas 4xx/5xx.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={HAPROXY_HTTP_NAME} problem={null} totalRecords={summary.requests} initialLine={editor.line} initialFilters={editor.filters}
   filterChoices={{haproxyWindow:editor.filters?.haproxyWindow&&editor.windowLabel?[{value:editor.filters.haproxyWindow,label:editor.windowLabel}]:[]}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}