import { useState } from 'react';
import { ELASTICSEARCH_SERVER_NAME } from '../../../../core/logs/parsers/elasticsearchServer.parser';
import type { ElasticsearchGroup, ElasticsearchSummary } from '../../../../core/logs/analysis/elasticsearchServerSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './ElasticsearchDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;scopeLabel?:string};
type Open=(target:Target)=>void;
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const scopeLabel=(scope:ElasticsearchSummary['nodeScopes'][number]['scope'])=>scope[0]+' / '+scope[1]+(scope[2]?' · '+scope[2]:'')+(scope[3]?' · '+scope[3]:'');
const dimensions=[
 ['cluster','Clústeres','Nombre declarado del clúster'],['node','Nodos','Nombre de nodo; consulta las identidades arriba'],
 ['logger','Loggers','Componente que registró el evento'],['exceptionType','Tipos de excepción','Clase declarada, sin inferir por texto'],
] as const;

function Rank({title,detail,groups,filter,open,omitted=0,missing=0}:{
 title:string;detail:string;groups:ElasticsearchGroup[];filter:string;open:Open;omitted?:number;missing?:number;
}){
 const max=Math.max(1,...groups.map(g=>g.count));
 const row=(group:ElasticsearchGroup)=><li key={group.name}>
   <button type="button" className={'ll-es-row'+(filter==='level'?' ll-es-level-'+group.name:'')} onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:group.name}})}>
     <span className="ll-es-body"><code>{group.name}</code><span className="ll-es-track"><i style={{width:group.count/max*100+'%'}}/></span></span>
     <span className="ll-es-amount"><strong>{nf.format(group.count)}</strong>{filter!=='level'&&<small>{nf.format(group.errors)} errores</small>}</span><span aria-hidden="true">›</span>
   </button></li>;
 return <section className="ll-dash-panel" aria-label={title}>
   <div className="ll-es-heading"><div><h2>{title}</h2><p>{detail}</p></div><span>{filter==='exceptionType'?'ERROR.TYPE':filter.toUpperCase()}</span></div>
   {groups.length?<><ol className="ll-es-list">{groups.slice(0,6).map(row)}</ol>{groups.length>6&&<details className="ll-es-more"><summary>Ver {nf.format(groups.length-6)} más</summary><ol className="ll-es-list">{groups.slice(6).map(row)}</ol></details>}</>:<p className="ll-dash-empty">Sin datos registrados.</p>}
   {(missing>0||omitted>0)&&<p className="ll-dash-note">{missing>0?nf.format(missing)+' sin este dato. ':''}{omitted>0?nf.format(omitted)+' fuera del límite de agrupación.':''}</p>}
 </section>;
}

export function ElasticsearchDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:ElasticsearchSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const metrics=[
   {label:'Eventos',value:summary.events,detail:'Dataset elasticsearch.server',icon:'file',tone:'violet',filters:{esRecord:'valid'}},
   {label:'Errores',value:summary.errors,detail:'ERROR y FATAL',icon:'error',tone:'pink',filters:{level:'@elasticsearch-errors'}},
   {label:'Avisos',value:summary.warnings,detail:'Nivel WARN',icon:'warning',tone:'orange',filters:{level:'WARN'}},
   {label:'Con excepción',value:summary.exceptionEvents,detail:'Campo error.type observado',icon:'trend',tone:'purple',filters:{esRecord:'exception'}},
 ] as const;
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{ELASTICSEARCH_SERVER_NAME}</h1>
     <p>Diagnóstico de nodos, componentes y excepciones del clúster a partir de los eventos ECS del servidor.</p></div>
     <div className="ll-dash-file ll-es-file"><strong>{file.name}</strong><span>elasticsearch.server · {formatFileSize(file.size)}</span>
       {result.invalidLines>0&&<span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen de Elasticsearch">
     {metrics.map(({filters,...metric})=><div className="ll-es-metric" key={metric.label}><MetricCard {...metric}/>
       <button type="button" className="ll-es-metric-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'}
         onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}
   </section>
   <div className="ll-es-panels">
     <section className="ll-dash-panel ll-es-wide" aria-label="Incidencias por identidad de nodo">
       <div className="ll-es-heading"><div><h2>Incidencias por identidad de nodo</h2><p>El mismo nombre puede existir en distintos clústeres. Se conservan UUID e ID declarados, sin deducir salud del clúster.</p></div><span>NODOS · ECS</span></div>
       {summary.nodeScopes.length?<><div className="ll-es-node-head"><span>Clúster / nodo</span><span>Distribución</span><span>Eventos</span><span>Errores</span><span>Avisos</span></div>
       <ol className="ll-es-list">{summary.nodeScopes.map(group=>{
         const [cluster,node,clusterUuid,nodeId]=group.scope;
         const openScope=(trigger:HTMLButtonElement,level?:string)=>setEditor({trigger,scopeLabel:scopeLabel(group.scope),filters:{esScope:group.key,...(level?{level}:{})}});
         return <li key={group.key} className="ll-es-node-row">
           <button type="button" className="ll-es-node-name" onClick={event=>openScope(event.currentTarget)}>
             <strong>{node}</strong><small>{cluster}</small><small>{clusterUuid?'UUID '+clusterUuid:'UUID no registrado'} · {nodeId?'ID '+nodeId:'ID no registrado'}</small>
           </button>
           <span className="ll-es-node-share" aria-hidden="true"><i className="ll-es-other" style={{width:(group.count-group.errors-group.warnings)/group.count*100+'%'}}/>
             <i className="ll-es-errors" style={{width:group.errors/group.count*100+'%'}}/><i className="ll-es-warnings" style={{width:group.warnings/group.count*100+'%'}}/></span>
           <button type="button" className="ll-es-count" aria-label={'Ver eventos de '+scopeLabel(group.scope)} onClick={event=>openScope(event.currentTarget)}>{nf.format(group.count)}</button>
           <button type="button" className="ll-es-count ll-es-count-error" aria-label={'Ver errores de '+scopeLabel(group.scope)} disabled={!group.errors} onClick={event=>openScope(event.currentTarget,'@elasticsearch-errors')}>{nf.format(group.errors)}</button>
           <button type="button" className="ll-es-count ll-es-count-warning" aria-label={'Ver avisos de '+scopeLabel(group.scope)} disabled={!group.warnings} onClick={event=>openScope(event.currentTarget,'WARN')}>{nf.format(group.warnings)}</button>
         </li>;
       })}</ol><p className="ll-es-legend"><span><i className="ll-es-other"/> Otros niveles</span><span><i className="ll-es-errors"/> ERROR/FATAL</span><span><i className="ll-es-warnings"/> WARN</span></p></>:<p className="ll-dash-empty">No se registraron nombres de clúster y nodo válidos.</p>}
       {(summary.missingScopes>0||summary.omittedScopes>0)&&<p className="ll-dash-note">{nf.format(summary.missingScopes)} eventos sin identidad agrupable. {nf.format(summary.omittedScopes)} fuera del límite. Totales generales intactos.</p>}
     </section>
     <Rank title="Tipos de excepción" detail="Clase declarada, ordenada por errores y frecuencia." groups={summary.groups.exceptionType} filter="exceptionType"
       open={setEditor} omitted={summary.omitted.exceptionType} missing={summary.missing.exceptionType}/>
     <Rank title="Loggers" detail="Componentes que registran eventos; ordenados por errores." groups={summary.groups.logger} filter="logger"
       open={setEditor} omitted={summary.omitted.logger} missing={summary.missing.logger}/>
     {dimensions.slice(0,2).map(([key,title,detail])=><Rank key={key} title={title} detail={detail} groups={summary.groups[key]} filter={key}
       open={setEditor} omitted={summary.omitted[key]} missing={summary.missing[key]}/>)}
     <Rank title="Severidades" detail="Niveles explícitos del servidor." groups={summary.levels} filter="level" open={setEditor}/>
     <section className="ll-dash-panel" aria-label="Alcance del diagnóstico">
       <div className="ll-es-heading"><div><h2>Alcance del diagnóstico</h2><p>Solo los registros disponibles en el archivo.</p></div><span>DATASET</span></div>
       <p className="ll-es-scope-note">Elasticsearch puede registrar nombres e identificadores de nodos, loggers y excepciones. El color de estas barras representa severidad del registro, no estado verde/amarillo/rojo del clúster. La latencia de búsquedas, uso de heap y estado de shards requieren otras métricas o registros.</p>
     </section>
     <section className="ll-dash-panel ll-es-wide" aria-label="Últimos errores">
       <div className="ll-es-heading"><div><h2>Últimos errores</h2><p>Ordenados por fecha UTC; abrir línea original con su excepción y traza si existen.</p></div><span>ÚLTIMOS 10</span></div>
       {summary.latestErrors.length?<ol className="ll-es-list">{summary.latestErrors.map(error=><li key={error.line}>
         <button type="button" className="ll-es-event" onClick={event=>setEditor({trigger:event.currentTarget,line:error.line})}>
           <span className={'ll-es-chip ll-es-chip-'+error.level}>{error.level}</span><span className="ll-es-event-message"><code>{error.message}</code>
           <small>{[error.cluster,error.node,error.exceptionType,dt.format(Date.parse(error.timestamp))+' UTC'].filter(Boolean).join(' · ')}</small></span><strong>Línea {nf.format(error.line)} ›</strong>
         </button></li>)}</ol>:<p className="ll-dash-empty">No hay errores registrados.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={ELASTICSEARCH_SERVER_NAME} problem={null} totalRecords={summary.events}
   initialLine={editor.line} initialFilters={editor.filters} filterChoices={{esScope:editor.filters?.esScope&&editor.scopeLabel?[{value:editor.filters.esScope,label:editor.scopeLabel}]:[]}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}