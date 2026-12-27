import { useState } from 'react';
import { MYSQL_ERROR_FORMAT, MYSQL_ERROR_NAME } from '../../../../core/logs/parsers/mysqlError.parser';
import type { MysqlErrorDashboardSummary, MysqlIncidentGroup } from '../../../../core/logs/analysis/mysqlErrorDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './MysqlErrorDashboard.css';

type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number;windowLabel?:string};
type Open=(target:Target)=>void;
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});

function IncidentRank({title,detail,tag,groups,filter,omitted,open}:{
 title:string;detail:string;tag:string;groups:MysqlIncidentGroup[];filter:'subsystem'|'threadId';omitted:number;open:Open;
}){
 const max=Math.max(1,...groups.map(g=>g.errors+g.warnings));
 return <section className="ll-dash-panel" aria-label={title}>
   <div className="ll-mysqlerr-heading"><div><h2>{title}</h2><p>{detail}</p></div><span>{tag}</span></div>
   {groups.length?<><ol className="ll-mysqlerr-list">{groups.map(group=><li key={group.name} className="ll-mysqlerr-incident">
     <button type="button" className="ll-mysqlerr-row" onClick={event=>open({trigger:event.currentTarget,filters:{mysqlRecord:'incident',[filter]:group.name}})}>
       <span className="ll-mysqlerr-body"><code>{group.name}</code><span className="ll-mysqlerr-track ll-mysqlerr-stacked"><i className="ll-mysqlerr-error" style={{width:group.errors/max*100+'%'}}/><i className="ll-mysqlerr-warning" style={{width:group.warnings/max*100+'%'}}/></span></span>
       <strong>{nf.format(group.errors+group.warnings)}</strong>
     </button>
     <button type="button" className="ll-mysqlerr-count ll-mysqlerr-count-error" disabled={!group.errors} aria-label={'Ver errores de '+group.name}
       onClick={event=>open({trigger:event.currentTarget,filters:{level:'Error',[filter]:group.name}})}>{nf.format(group.errors)}</button>
     <button type="button" className="ll-mysqlerr-count ll-mysqlerr-count-warning" disabled={!group.warnings} aria-label={'Ver avisos de '+group.name}
       onClick={event=>open({trigger:event.currentTarget,filters:{level:'Warning',[filter]:group.name}})}>{nf.format(group.warnings)}</button>
   </li>)}</ol><p className="ll-mysqlerr-legend"><span><i className="ll-mysqlerr-error"/>Error</span><span><i className="ll-mysqlerr-warning"/>Warning</span></p></>:<p className="ll-dash-empty">No hay incidencias registradas.</p>}
   {omitted>0&&<p className="ll-dash-note">{nf.format(omitted)} incidencias fuera del límite; incluidas en totales.</p>}
 </section>;
}

export function MysqlErrorDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:MysqlErrorDashboardSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const metrics=[
   {label:'Eventos',value:result.parsedLines,detail:'Registros válidos',icon:'file',tone:'violet',filters:{mysqlRecord:'valid'}},
   {label:'Errores',value:summary.errors,detail:'Nivel Error',icon:'error',tone:'pink',filters:{level:'Error'}},
   {label:'Avisos',value:summary.warnings,detail:'Nivel Warning',icon:'warning',tone:'orange',filters:{level:'Warning'}},
   {label:'System / Note',value:summary.systems+summary.notes,detail:'Registros no incidentales',icon:'trend',tone:'purple',filters:{mysqlRecord:'regular'}},
 ] as const;
 const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors+b.warnings)??[]));
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{MYSQL_ERROR_NAME}</h1>
     <p>Diagnóstico de incidencias del motor MySQL 8: subsistemas, códigos MY, hilos y mensajes del servidor.</p></div>
     <div className="ll-dash-file ll-mysqlerr-file"><strong>{file.name}</strong><span>MySQL 8 · {formatFileSize(file.size)}</span>
       {result.invalidLines>0&&<span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen de MySQL">
     {metrics.map(({filters,...metric})=><div className="ll-mysqlerr-metric" key={metric.label}><MetricCard {...metric}/>
       <button type="button" className="ll-mysqlerr-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'}
         onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}
   </section>
   <div className="ll-mysqlerr-panels">
     <section className="ll-dash-panel ll-mysqlerr-wide" aria-label="Incidencias en el tiempo">
       <div className="ll-mysqlerr-heading"><div><h2>Incidencias en el tiempo</h2><p>Errores y avisos normalizados a UTC. Selecciona un tramo para ver las líneas originales.</p></div><span>UTC</span></div>
       {summary.trend?<><div className="ll-mysqlerr-chart">{summary.trend.buckets.map(b=><button type="button" key={b.time} disabled={!b.errors&&!b.warnings} className="ll-mysqlerr-column"
         aria-label={dt.format(b.time)+': '+nf.format(b.errors)+' errores / '+nf.format(b.warnings)+' avisos'}
         title={dt.format(b.time)+': '+nf.format(b.errors)+' errores / '+nf.format(b.warnings)+' avisos'}
         onClick={event=>setEditor({trigger:event.currentTarget,filters:{mysqlWindow:b.time+':'+(b.time+summary.trend!.stepMs)},windowLabel:dt.format(b.time)+' UTC'})}>
         <i className="ll-mysqlerr-error" style={{height:b.errors/peak*100+'%'}}/><i className="ll-mysqlerr-warning" style={{height:b.warnings/peak*100+'%'}}/>
       </button>)}</div><div className="ll-mysqlerr-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div>
       <p className="ll-mysqlerr-legend"><span><i className="ll-mysqlerr-error"/>Error</span><span><i className="ll-mysqlerr-warning"/>Warning</span></p></>:<p className="ll-dash-empty">No hay errores ni avisos con fecha.</p>}
     </section>
     <IncidentRank title="Incidencias por subsistema" detail="InnoDB, Server y demás subsistemas declarados." tag="SUBSISTEMAS" groups={summary.subsystemIncidents}
       filter="subsystem" omitted={summary.omittedIncidentGroups} open={setEditor}/>
     <IncidentRank title="Hilos con incidencias" detail="Identificador original de hilo, sin convertirlo a número." tag="THREAD ID" groups={summary.threads}
       filter="threadId" omitted={summary.omittedThreadGroups} open={setEditor}/>
     <section className="ll-dash-panel ll-mysqlerr-wide" aria-label="Diagnósticos por código MY">
       <div className="ll-mysqlerr-heading"><div><h2>Diagnósticos por código MY</h2><p>Código, subsistema y nivel exactos. El mensaje mostrado es el primer ejemplo registrado, no una causa inferida.</p></div><span>TOP 10 · MY</span></div>
       {summary.diagnostics.length?<ol className="ll-mysqlerr-list">{summary.diagnostics.map(group=><li key={[group.level,group.code,group.subsystem].join(':')}>
         <button type="button" className="ll-mysqlerr-event" onClick={event=>setEditor({trigger:event.currentTarget,filters:{level:group.level,errorCode:group.code,subsystem:group.subsystem}})}>
           <span className={'ll-mysqlerr-chip ll-mysqlerr-chip-'+group.level}>{group.level}</span><span className="ll-mysqlerr-event-message"><code>{group.code} · {group.subsystem}</code><small>{group.message}</small></span><strong>{nf.format(group.count)} ›</strong>
         </button></li>)}</ol>:<p className="ll-dash-empty">No hay diagnósticos de Error o Warning.</p>}
       {summary.omittedDiagnostics>0&&<p className="ll-dash-note">{nf.format(summary.omittedDiagnostics)} diagnósticos fuera del límite de agrupación.</p>}
     </section>
     <section className="ll-dash-panel" aria-label="Mensajes del sistema">
       <div className="ll-mysqlerr-heading"><div><h2>Mensajes del sistema</h2><p>Eventos System y Note separados de las incidencias.</p></div><span>SERVIDOR</span></div>
       <div className="ll-mysqlerr-system-cards">{(['System','Note'] as const).map(level=><button key={level} type="button" className="ll-mysqlerr-system-card"
         disabled={!(level==='System'?summary.systems:summary.notes)} onClick={event=>setEditor({trigger:event.currentTarget,filters:{level}})}>
         <small>{level}</small><strong>{nf.format(level==='System'?summary.systems:summary.notes)}</strong><span>Ver registros ›</span>
       </button>)}</div>
       {summary.recentSystems.length?<ol className="ll-mysqlerr-list">{summary.recentSystems.map(record=><li key={record.line}><button type="button" className="ll-mysqlerr-event"
         onClick={event=>setEditor({trigger:event.currentTarget,line:record.line})}><span className="ll-mysqlerr-event-message"><code>{record.message}</code><small>{record.code} · {record.subsystem}</small></span><strong>Línea {nf.format(record.line)} ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">No hay mensajes System.</p>}
     </section>
     <section className="ll-dash-panel" aria-label="Últimos errores">
       <div className="ll-mysqlerr-heading"><div><h2>Últimos errores</h2><p>Por orden del archivo; abre el contexto original.</p></div><span>ÚLTIMOS 6</span></div>
       {summary.recentErrors.length?<ol className="ll-mysqlerr-list">{summary.recentErrors.map(record=><li key={record.line}><button type="button" className="ll-mysqlerr-event"
         onClick={event=>setEditor({trigger:event.currentTarget,line:record.line})}><span className="ll-mysqlerr-event-message"><code>{record.message}</code><small>{record.code} · {record.subsystem}</small></span><strong>Línea {nf.format(record.line)} ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">Este archivo no contiene eventos de nivel Error.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={MYSQL_ERROR_FORMAT} format={MYSQL_ERROR_NAME} problem={null} totalRecords={result.parsedLines}
   initialLine={editor.line} initialFilters={editor.filters} filterChoices={{mysqlWindow:editor.filters?.mysqlWindow&&editor.windowLabel?[{value:editor.filters.mysqlWindow,label:editor.windowLabel}]:[]}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}