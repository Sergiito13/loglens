import { useEffect, useRef, useState } from 'react';
import { WINDOWS_EVENT_XML_NAME, WINDOWS_EVENT_XML_FORMAT } from '../../../../core/logs/parsers/windowsEventXmlSyntax';
import type { WindowsEventGroups, WindowsEventXmlSummary } from '../../../../core/logs/analysis/windowsEventXmlSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { windowsXmlEditorFile } from '../../../../core/logs/processing/processWindowsEventXml';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './WindowsEventXmlDashboard.css';

type Target={file:File;line?:number;trigger:HTMLButtonElement;filters?:EditorFilterValues;labels?:Record<string,string>};
type Open=(trigger:HTMLButtonElement,filters?:EditorFilterValues,line?:number,labels?:Record<string,string>)=>void;
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
function Ranking({title,note,groups,filter,open,busy}:{title:string;note:string;groups:WindowsEventGroups;filter:string;open:Open;busy:boolean}){
 const max=Math.max(1,...groups.groups.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}>
   <div className="ll-wev-heading"><div><h2>{title}</h2><p>{note}</p></div><span>TOP 12</span></div>
   {groups.groups.length?<ol className="ll-wev-list">{groups.groups.map(g=><li className="ll-wev-group" key={g.name}>
     <button type="button" className="ll-wev-row" disabled={busy} onClick={e=>open(e.currentTarget,{[filter]:g.name},undefined,{[filter]:g.name})}>
       <span className="ll-wev-body"><code>{g.name}</code><span className="ll-wev-track"><i className="ll-wev-error" style={{width:g.errors/max*100+'%'}}/><i className="ll-wev-warning" style={{width:g.warnings/max*100+'%'}}/><i className="ll-wev-other" style={{width:(g.count-g.errors-g.warnings)/max*100+'%'}}/></span>
         <small>Primera aparición · línea {nf.format(g.firstLine)}</small></span><strong>{nf.format(g.count)}</strong>
     </button>
     {filter!=='winLevel'&&<><button type="button" className="ll-wev-count ll-wev-count-error" disabled={busy||!g.errors} aria-label={'Ver errores de '+g.name} onClick={e=>open(e.currentTarget,{[filter]:g.name,winLevel:'errors'},undefined,{[filter]:g.name})}>{g.errors}</button>
       <button type="button" className="ll-wev-count ll-wev-count-warning" disabled={busy||!g.warnings} aria-label={'Ver avisos de '+g.name} onClick={e=>open(e.currentTarget,{[filter]:g.name,winLevel:'WARNING'},undefined,{[filter]:g.name})}>{g.warnings}</button></>}
   </li>)}</ol>:<p className="ll-dash-empty">No hay datos para agrupar.</p>}
   <p className="ll-wev-legend"><span><i className="ll-wev-error"/>Críticos y errores</span><span><i className="ll-wev-warning"/>Avisos</span><span><i className="ll-wev-other"/>Resto</span></p>
   {groups.omitted>0&&<p className="ll-dash-note">{nf.format(groups.omitted)} eventos fuera del límite; incluidos en totales.</p>}
   {groups.unknown>0&&<p className="ll-dash-note">{nf.format(groups.unknown)} eventos sin dato disponible.</p>}
 </section>;
}
export function WindowsEventXmlDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:WindowsEventXmlSummary}){
 const [editor,setEditor]=useState<Target|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const prepared=useRef<File|null>(null),request=useRef(0);
 useEffect(()=>()=>{request.current++},[]);
 const open:Open=async(trigger,filters,line,labels)=>{
   const id=++request.current;setBusy(true);setError('');
   try{const converted=prepared.current??await windowsXmlEditorFile(file);if(request.current!==id)return;prepared.current=converted;setEditor({file:converted,line,trigger,filters,labels});}
   catch{if(request.current===id)setError('No se pudo preparar el XML para abrirlo en el editor.');}
   finally{if(request.current===id)setBusy(false);}
 };
 const metrics=[
   {label:'Eventos',value:summary.events,detail:'Registros XML válidos',icon:'file',tone:'violet',level:'valid'},
   {label:'Errores',value:summary.errors,detail:'Nivel 1 crítico y 2 error',icon:'error',tone:'pink',level:'errors'},
   {label:'Avisos',value:summary.warnings,detail:'Nivel 3 advertencia',icon:'warning',tone:'orange',level:'WARNING'},
   {label:'Críticos',value:summary.levels.find(l=>l.name==='CRITICAL')?.count??0,detail:'Nivel 1 original',icon:'critical',tone:'purple',level:'CRITICAL'},
 ] as const;
 const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors+b.warnings)??[]));
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" disabled={busy} onClick={e=>open(e.currentTarget)}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{WINDOWS_EVENT_XML_NAME}</h1>
   <p>Diagnóstico por proveedor, Event ID, canal y equipo. Análisis local de eventos XML.</p></div><div className="ll-dash-file ll-wev-file"><strong>{file.name}</strong><span>XML · {formatFileSize(file.size)}</span><span>{summary.computers.tracked}{summary.computers.omitted?'+':''} equipos identificados</span></div></section>
   <section className="ll-dash-metrics" aria-label="Resumen de Windows Event Log">{metrics.map(({level,...metric})=>
     <div key={metric.label} className="ll-wev-metric"><MetricCard {...metric}/><button type="button" className="ll-wev-action" disabled={busy||!metric.value} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>open(e.currentTarget,{winLevel:level})}/></div>)}</section>
   <p className="ll-dash-note">{summary.invalidEvents>0?nf.format(summary.invalidEvents)+(summary.invalidEvents===1?' evento inválido · ':' eventos inválidos · '):''}{summary.undated>0?nf.format(summary.undated)+' sin fecha UTC · ':''}{summary.unknownLevel>0?nf.format(summary.unknownLevel)+' nivel desconocido o personalizado · ':''}Nivel 0 (Log Always) no es un error. El editor muestra líneas físicas: eventos compactos pueden compartir línea.</p>
   {busy&&<p role="status">Preparando editor.</p>}{error&&<p role="alert">{error}</p>}
   <div className="ll-wev-panels">
     <section className="ll-dash-panel ll-wev-wide" aria-label="Actividad de eventos">
       <div className="ll-wev-heading"><div><h2>Actividad de eventos</h2><p>Incidencias por fecha UTC. Selecciona un intervalo para ver el XML original.</p></div><span>UTC</span></div>
       {summary.trend?<><div className="ll-wev-chart">{summary.trend.buckets.map(b=><button type="button" className="ll-wev-column" key={b.time} disabled={busy||(!b.errors&&!b.warnings)} title={dt.format(b.time)+': '+b.errors+' errores / '+b.warnings+' avisos'} aria-label={dt.format(b.time)+': '+b.errors+' errores / '+b.warnings+' avisos'}
         onClick={e=>open(e.currentTarget,{winWindow:b.time+':'+(b.time+summary.trend!.stepMs)},undefined,{winWindow:dt.format(b.time)+' UTC'})}><i className="ll-wev-error" style={{height:b.errors/peak*100+'%'}}/><i className="ll-wev-warning" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
         <div className="ll-wev-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div><p className="ll-wev-legend"><span><i className="ll-wev-error"/>Críticos y errores</span><span><i className="ll-wev-warning"/>Avisos</span></p></>:<p className="ll-dash-empty">No hay incidencias con fecha.</p>}
     </section>
     <Ranking title="Proveedores" note="Proveedores ordenados por errores registrados." groups={summary.providers} filter="win-provider" open={open} busy={busy}/>
     <Ranking title="Identificadores de evento" note="Event ID junto a su proveedor; no es un ID global." groups={summary.eventIds} filter="winEvent" open={open} busy={busy}/>
     <Ranking title="Equipos" note="Origen registrado en Computer." groups={summary.computers} filter="win-computer" open={open} busy={busy}/>
     <Ranking title="Canales" note="Sistema, aplicación y canales específicos." groups={summary.channels} filter="win-channel" open={open} busy={busy}/>
     <Ranking title="Severidades" note="Nivel original sin inferir por texto." groups={{groups:summary.levels,tracked:summary.levels.length,omitted:0,unknown:0}} filter="winLevel" open={open} busy={busy}/>
     <section className="ll-dash-panel" aria-label="Últimas incidencias"><div className="ll-wev-heading"><div><h2>Últimas incidencias</h2><p>Orden del archivo. Metadatos sin exponer el contenido privado.</p></div><span>ÚLTIMAS 6</span></div>
       {summary.recent.length?<ol className="ll-wev-list">{summary.recent.map((g,i)=><li key={i}><button type="button" className="ll-wev-row" disabled={busy} onClick={e=>open(e.currentTarget,undefined,g.line)}>
         <span className="ll-wev-body"><code>{g.provider} · {g.eventId}</code><small>{g.level} · {g.channel} · {g.computer}{g.time!==null?' · '+dt.format(g.time)+' UTC':''}</small></span><strong>Línea {nf.format(g.line)} ›</strong>
       </button></li>)}</ol>:<p className="ll-dash-empty">No hay errores ni avisos.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={editor.file} formatId={WINDOWS_EVENT_XML_FORMAT} format={WINDOWS_EVENT_XML_NAME} problem={null} totalRecords={result.parsedLines} initialLine={editor.line}
   initialFilters={editor.filters} filterChoices={Object.fromEntries(Object.entries(editor.labels??{}).filter(([id])=>id!=='winLevel').map(([id,label])=>[id,[{value:editor.filters![id],label}]]))}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}