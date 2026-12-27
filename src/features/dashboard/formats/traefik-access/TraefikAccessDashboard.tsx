import { useState } from 'react';
import { LogExplorer } from '../../../explorer/LogExplorer';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { TRAEFIK_ACCESS_FORMAT, TRAEFIK_ACCESS_NAME } from '../../../../core/logs/parsers/traefikAccessSyntax';
import { TRAEFIK_ORIGIN_GROUPS, type TraefikAccessSummary } from '../../../../core/logs/analysis/traefikAccessSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './TraefikAccessDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
const nf=new Intl.NumberFormat('es-ES',{maximumFractionDigits:3});

export function TraefikAccessDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:TraefikAccessSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const metrics=[
   {label:'Peticiones',value:summary.requests,detail:'Registros válidos',icon:'file',tone:'violet',filters:{traefikRecord:'valid'}},
   {label:'HTTP 5xx al cliente',value:summary.client5xx,detail:'DownstreamStatus',icon:'error',tone:'pink',filters:{downstreamStatus:'5xx'}},
   {label:'HTTP 5xx al hacer proxy',value:summary.proxyOutcome5xx,detail:'OriginStatus 5xx registrado',icon:'warning',tone:'orange',filters:{originStatus:'5xx'}},
   {label:'Peticiones con reintento',value:summary.retriedRequests,detail:'RetryAttempts > 0',icon:'critical',tone:'purple',filters:{traefikRecord:'retry'}},
 ] as const;
 const serviceMax=Math.max(1,...summary.services.map(s=>s.p95MsUpperBound));
 const routeMax=Math.max(1,...summary.routes.map(r=>r.failures));
 const routerMax=Math.max(1,...summary.routers.map(r=>r.requests));
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{TRAEFIK_ACCESS_NAME}</h1>
   <p>Diagnóstico del proxy inverso: compara respuesta al cliente con resultado de origen, reintentos y latencia de servicio.</p></div><div className="ll-dash-file ll-tfk-file"><strong>{file.name}</strong><span>JSON · {formatFileSize(file.size)}</span>{result.invalidLines>0&&<span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen de Traefik">{metrics.map(({filters,...metric})=>
     <div key={metric.label} className="ll-tfk-metric"><MetricCard {...metric}/><button type="button" className="ll-tfk-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
   <div className="ll-tfk-panels">
     <section className="ll-dash-panel ll-tfk-wide" aria-label="Origen frente al cliente"><div className="ll-tfk-heading"><div><h2>Origen frente al cliente</h2><p>Compara códigos nativos. Los 5xx al cliente y al origen pueden solaparse; no se suman como fallos independientes.</p></div><span>MATRIZ HTTP</span></div>
       <div className="ll-tfk-matrix"><div className="ll-tfk-matrix-head"><span>OriginStatus</span><span>Cliente 5xx</span><span>Cliente no 5xx</span><span>Total</span></div>
       {TRAEFIK_ORIGIN_GROUPS.map(key=>{const g=summary.outcomes[key],total=g.client5xx+g.other;return <div className="ll-tfk-matrix-row" key={key}>
         <button type="button" disabled={!total} className="ll-tfk-matrix-label" onClick={e=>setEditor({trigger:e.currentTarget,filters:{originStatus:key}})}>{key==='zero'?'0 · sin proxy reportado':key==='missing'?'Sin dato de origen':key}</button>
         <button type="button" disabled={!g.client5xx} className="ll-tfk-matrix-error" onClick={e=>setEditor({trigger:e.currentTarget,filters:{originStatus:key,downstreamStatus:'5xx'}})}>{nf.format(g.client5xx)}</button>
         <button type="button" disabled={!g.other} className="ll-tfk-matrix-other" onClick={e=>setEditor({trigger:e.currentTarget,filters:{originStatus:key,traefikRecord:'non5xx'}})}>{nf.format(g.other)}</button>
         <strong>{nf.format(total)}</strong></div>;})}</div>
       <p className="ll-dash-note">OriginStatus 0 se mantiene separado de un código HTTP; un valor ausente no demuestra que el backend falló.</p>
     </section>
     <section className="ll-dash-panel" aria-label="Routers y reintentos"><div className="ll-tfk-heading"><div><h2>Routers y reintentos</h2><p>Tráfico, 5xx al cliente y peticiones reintentadas por router.</p></div><span>ROUTER</span></div>
       {summary.routers.length?<ol className="ll-tfk-list">{summary.routers.map(g=><li className="ll-tfk-group" key={g.name}>
         <button type="button" className="ll-tfk-row" onClick={e=>setEditor({trigger:e.currentTarget,filters:{router:g.name}})}><span className="ll-tfk-body"><code>{g.name}</code><span className="ll-tfk-track"><i className="ll-tfk-error" style={{width:g.failures/routerMax*100+'%'}}/><i className="ll-tfk-other" style={{width:(g.requests-g.failures)/routerMax*100+'%'}}/></span></span><strong>{nf.format(g.requests)}</strong></button>
         <button type="button" className="ll-tfk-count ll-tfk-count-error" disabled={!g.failures} aria-label={'Ver 5xx de '+g.name} onClick={e=>setEditor({trigger:e.currentTarget,filters:{router:g.name,downstreamStatus:'5xx'}})}>{g.failures}</button>
         <button type="button" className="ll-tfk-count ll-tfk-count-warning" disabled={!g.retried} aria-label={'Ver reintentos de '+g.name} onClick={e=>setEditor({trigger:e.currentTarget,filters:{router:g.name,traefikRecord:'retry'}})}>{g.retried}</button>
       </li>)}</ol>:<p className="ll-dash-empty">No hay routers identificados.</p>}
       <p className="ll-tfk-legend"><span><i className="ll-tfk-error"/>5xx</span><span><i className="ll-tfk-warning"/>Reintentos (pueden coincidir)</span></p>
       {summary.omittedRouterRequests>0&&<p className="ll-dash-note">{nf.format(summary.omittedRouterRequests)} peticiones fuera del límite; incluidas en totales.</p>}
     </section>
     <section className="ll-dash-panel" aria-label="Latencia p95 por servicio"><div className="ll-tfk-heading"><div><h2>Latencia p95 por servicio</h2><p>Límite superior estimado del tiempo total en ms, no solo el origen.</p></div><span>SERVICIO</span></div>
       {summary.services.length?<ol className="ll-tfk-list">{summary.services.map(g=><li key={g.name}><button type="button" className="ll-tfk-row" onClick={e=>setEditor({trigger:e.currentTarget,filters:{service:g.name,traefikRecord:'timed'}})}>
         <span className="ll-tfk-body"><code>{g.name}</code><span className="ll-tfk-track"><i className="ll-tfk-other" style={{width:g.p95MsUpperBound/serviceMax*100+'%'}}/></span><small>{nf.format(g.samples)} {g.samples===1?'muestra':'muestras'}</small></span><strong>{nf.format(g.p95MsUpperBound)} ms ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">No hay servicios con duración informada.</p>}
       {summary.omittedServiceSamples>0&&<p className="ll-dash-note">{nf.format(summary.omittedServiceSamples)} muestras fuera del límite de 256 servicios distintos.</p>}
     </section>
     <section className="ll-dash-panel ll-tfk-wide" aria-label="Rutas con 5xx"><div className="ll-tfk-heading"><div><h2>Rutas con más respuestas 5xx al cliente</h2><p>Ruta y método originales normalizados sin query, con acceso a todos sus fallos o a la primera línea.</p></div><span>RUTAS</span></div>
       {summary.routes.length?<ol className="ll-tfk-list">{summary.routes.map(g=><li key={g.name} className="ll-tfk-group"><button type="button" className="ll-tfk-row" onClick={e=>setEditor({trigger:e.currentTarget,filters:{traefikRoute:g.name,downstreamStatus:'5xx'}})}>
          <span className="ll-tfk-body"><code>{g.name}</code><span className="ll-tfk-track"><i className="ll-tfk-error" style={{width:g.failures/routeMax*100+'%'}}/></span></span><strong>{nf.format(g.failures)}</strong></button><button type="button" className="ll-tfk-count" onClick={e=>setEditor({trigger:e.currentTarget,line:g.line})}>Línea {nf.format(g.line)} ›</button></li>)}</ol>:<p className="ll-dash-empty">No hay respuestas HTTP 5xx al cliente.</p>}
       {summary.omittedRouteFailures>0&&<p className="ll-dash-note">{nf.format(summary.omittedRouteFailures)} fallos fuera del límite de 256 rutas distintas.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={TRAEFIK_ACCESS_FORMAT} format={TRAEFIK_ACCESS_NAME} totalRecords={summary.requests} problem={null} initialLine={editor.line} initialFilters={editor.filters}
   filterChoices={{traefikRoute:summary.routes.map(g=>({value:g.name,label:g.name}))}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}