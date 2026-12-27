import { useState } from 'react';
import { SQL_SERVER_NAME } from '../../../../core/logs/parsers/sqlServerError.parser';
import { SQL_SEVERITY_BANDS, type SqlServerGroup, type SqlServerSummary } from '../../../../core/logs/analysis/sqlServerErrorSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { sqlServerTextFile } from '../../../../core/logs/processing/sqlServerEncoding';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './SqlServerDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
type Open=(target:Target)=>void;
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const codes:Record<string,string>={'18456':'Inicio de sesión fallido','9002':'Registro de transacciones lleno','823':'Error de E/S','824':'Error lógico de E/S','825':'Lectura recuperada tras reintento','1205':'Interbloqueo','701':'Memoria insuficiente'};

function Rank({title,detail,tag,groups,filter,open,omitted=0}:{
  title:string;detail:string;tag:string;groups:SqlServerGroup[];filter:'process'|'errorNumber'|'severity';open:Open;omitted?:number;
}){
 const max=Math.max(1,...groups.map(g=>g.count));
 const row=(group:SqlServerGroup)=><li key={group.name}>
   <button type="button" className={'ll-sql-row'+(filter==='severity'?' ll-sql-level-'+(Number(group.name)>=20?'critical':Number(group.name)>=11?'error':'info'):'')}
     onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:group.name}})}>
     <span className="ll-sql-body"><span><code>{group.name}</code>{filter==='errorNumber'&&codes[group.name]&&<small> · {codes[group.name]}</small>}</span>
       <span className="ll-sql-track"><i style={{width:group.count/max*100+'%'}}/></span></span>
     <span className="ll-sql-amount"><strong>{nf.format(group.count)}</strong>{filter==='process'&&<small>{nf.format(group.errors)} errores</small>}</span><span aria-hidden="true">›</span>
   </button></li>;
 return <section className="ll-dash-panel" aria-label={title}>
   <div className="ll-sql-heading"><div><h2>{title}</h2><p>{detail}</p></div><span>{tag}</span></div>
   {groups.length?<><ol className="ll-sql-list">{groups.slice(0,6).map(row)}</ol>{groups.length>6&&<details className="ll-sql-more"><summary>Ver {nf.format(groups.length-6)} más</summary><ol className="ll-sql-list">{groups.slice(6).map(row)}</ol></details>}</>:<p className="ll-dash-empty">Sin datos registrados.</p>}
   {omitted>0&&<p className="ll-dash-note">{nf.format(omitted)} registros fuera del límite de agrupación; incluidos en totales.</p>}
 </section>;
}

export function SqlServerDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:SqlServerSummary}){
 const [editor,setEditor]=useState<(Target&{file:File})|null>(null);
 const [failure,setFailure]=useState('');
 async function openEditor(target:Target){
   try{setFailure('');setEditor({...target,file:await sqlServerTextFile(file) as File});}
   catch(error){setFailure(error instanceof Error?error.message:'No se pudo abrir el editor.');}
 }
 const open:Open=target=>void openEditor(target);
 const metrics=[
  {label:'Registros',value:summary.events,detail:'Cabecera nativa válida',icon:'file',tone:'violet',filters:{sqlRecord:'valid'}},
  {label:'Errores',value:summary.errors,detail:'Severidad explícita 11-25',icon:'error',tone:'pink',filters:{sqlRecord:'ERROR'}},
  {label:'Información',value:summary.informational,detail:'Severidad explícita 0-10',icon:'trend',tone:'purple',filters:{sqlRecord:'INFO'}},
  {label:'Sin severidad',value:summary.unknown,detail:'No clasificados',icon:'file',tone:'violet',filters:{sqlRecord:'UNKNOWN'}},
 ] as const;
 const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors)??[]));
 const diagnosticMax=Math.max(1,...summary.diagnosticPairs.map(g=>g.count));
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>open({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{SQL_SERVER_NAME}</h1>
     <p>Diagnóstico del motor de base de datos: códigos, estado, severidad y procesos. Hora del servidor sin zona.</p></div>
     <div className="ll-dash-file ll-sql-file"><strong>{file.name}</strong><span>ERRORLOG · {formatFileSize(file.size)}</span>
       {result.invalidLines>0&&<span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen SQL Server">
     {metrics.map(({filters,...metric})=><div className="ll-sql-metric" key={metric.label}><MetricCard {...metric}/>
       <button type="button" className="ll-sql-metric-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'}
         onClick={event=>open({trigger:event.currentTarget,filters})}/></div>)}
   </section>
   {failure&&<p role="alert">{failure}</p>}
   <div className="ll-sql-panels">
     <section className="ll-dash-panel ll-sql-wide" aria-label="Incidencias en el tiempo">
       <div className="ll-sql-heading"><div><h2>Incidencias en el tiempo</h2><p>Solo errores con severidad explícita. Hora local del registro, sin convertir a UTC.</p></div><span>INCIDENCIAS</span></div>
       {summary.trend?<>
         <div className="ll-sql-chart" aria-label="Tramos de errores">{summary.trend.buckets.map(b=><button type="button" key={b.time} disabled={!b.errors}
           title={dt.format(b.time)+': '+nf.format(b.errors)+' errores'} aria-label={dt.format(b.time)+': '+nf.format(b.errors)+' errores'}
           className="ll-sql-bucket" onClick={event=>open({trigger:event.currentTarget,filters:{sqlWindow:b.time+':'+(b.time+summary.trend!.stepMs)},windowLabel:dt.format(b.time)+' · hora del servidor'})}>
           <i style={{height:b.errors/peak*100+'%'}}/></button>)}</div>
         <div className="ll-sql-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div>
       </>:<p className="ll-dash-empty">No hay incidencias con severidad explícita.</p>}
     </section>
     <section className="ll-dash-panel" aria-label="Gravedad de diagnósticos">
       <div className="ll-sql-heading"><div><h2>Gravedad de diagnósticos</h2><p>Rangos numéricos declarados; no se atribuye nivel al texto libre.</p></div><span>SEVERIDAD</span></div>
       <div className="ll-sql-severity-share" aria-hidden="true">{SQL_SEVERITY_BANDS.map(b=><i key={b.id} className={'ll-sql-band-'+b.id} style={{width:(summary.events?summary.bands[b.id]/summary.events*100:0)+'%'}}/>)}<i className="ll-sql-unknown" style={{width:(summary.events?summary.unknown/summary.events*100:0)+'%'}}/></div>
       <ol className="ll-sql-list">{SQL_SEVERITY_BANDS.map(b=><li key={b.id}><button type="button" className="ll-sql-band-row" disabled={!summary.bands[b.id]}
         onClick={event=>open({trigger:event.currentTarget,filters:{sqlBand:b.id}})}>
         <span><i className={'ll-sql-band-'+b.id}/>{b.id} · {b.label}</span><strong>{nf.format(summary.bands[b.id])}</strong><span aria-hidden="true">›</span>
       </button></li>)}
       <li><button type="button" className="ll-sql-band-row" disabled={!summary.unknown} onClick={event=>open({trigger:event.currentTarget,filters:{sqlRecord:'UNKNOWN'}})}>
         <span><i className="ll-sql-unknown"/>Sin severidad</span><strong>{nf.format(summary.unknown)}</strong><span aria-hidden="true">›</span>
       </button></li></ol>
     </section>
     <Rank title="Códigos de diagnóstico" detail="Códigos explícitos, incluidos informativos." tag="ERROR NUMBER" groups={summary.errorCodes} filter="errorNumber" open={open} omitted={summary.omittedCodes}/>
     <section className="ll-dash-panel ll-sql-wide" aria-label="Errores por código y estado">
       <div className="ll-sql-heading"><div><h2>Errores por código y estado</h2><p>El mismo código puede tener estados distintos. Selecciona la combinación exacta; no se deduce su causa por el estado.</p></div><span>CÓDIGO + STATE</span></div>
       {summary.diagnosticPairs.length?<ol className="ll-sql-list">{summary.diagnosticPairs.map(group=>{
         const [errorNumber,state]=group.name.split(':');return <li key={group.name}><button type="button" className="ll-sql-row"
           onClick={event=>open({trigger:event.currentTarget,filters:{sqlRecord:'ERROR',errorNumber,state}})}>
           <span className="ll-sql-body"><span><code>{errorNumber}</code> · Estado {state}{codes[errorNumber]&&<small> · {codes[errorNumber]}</small>}</span>
             <span className="ll-sql-track"><i style={{width:group.count/diagnosticMax*100+'%'}}/></span></span>
           <strong>{nf.format(group.count)}</strong><span aria-hidden="true">›</span></button></li>;
       })}</ol>:<p className="ll-dash-empty">No hay errores con código y estado explícitos.</p>}
       {summary.omittedPairs>0&&<p className="ll-dash-note">{nf.format(summary.omittedPairs)} registros fuera del límite de agrupación.</p>}
     </section>
     <Rank title="Procesos" detail="Proceso o SPID registrado; volumen y errores explícitos." tag="SPID" groups={summary.processes} filter="process" open={open} omitted={summary.omittedProcesses}/>
     <Rank title="Severidades exactas" detail="Nivel numérico explícito." tag="NIVEL" groups={summary.severities} filter="severity" open={open}/>
     <section className="ll-dash-panel ll-sql-wide" aria-label="Últimos errores">
       <div className="ll-sql-heading"><div><h2>Últimos errores</h2><p>Hora del servidor; código, estado y proceso de la línea original.</p></div><span>ÚLTIMOS 10</span></div>
       {summary.latestErrors.length?<ol className="ll-sql-list">{summary.latestErrors.map(error=><li key={error.line}>
         <button type="button" className="ll-sql-event" onClick={event=>open({trigger:event.currentTarget,line:error.line})}>
           <span className={'ll-sql-chip '+(error.severity>=20?'ll-sql-chip-critical':'')}>Nivel {error.severity}</span>
           <span className="ll-sql-event-message"><code>{error.message}</code><small>{error.process} · {dt.format(Date.parse(error.timestamp+'Z'))}</small></span><strong>Línea {nf.format(error.line)} ›</strong>
         </button></li>)}</ol>:<p className="ll-dash-empty">No hay errores con severidad explícita.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={editor.file} formatId={result.format} format={SQL_SERVER_NAME} problem={null} totalRecords={summary.events}
   initialLine={editor.line} initialFilters={editor.filters} filterChoices={{sqlWindow:editor.filters?.sqlWindow&&editor.windowLabel?[{value:editor.filters.sqlWindow,label:editor.windowLabel}]:[]}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}