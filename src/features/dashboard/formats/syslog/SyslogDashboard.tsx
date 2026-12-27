import { useState } from 'react';
import { SYSLOG_NAME } from '../../../../core/logs/parsers/syslogSyntax';
import type { SyslogGroup, SyslogSummary } from '../../../../core/logs/analysis/syslogSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { SyslogIncidentRanking } from './SyslogIncidentRanking';
import './SyslogDashboard.css';

type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number;windowLabel?:string};
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
export function SyslogDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:SyslogSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const open=(id:string)=>(g:SyslogGroup,trigger:HTMLButtonElement,level?:string)=>setEditor({trigger,filters:{[id]:g.name,...(level?{level}:{})}});
 const metrics=[
   {label:'Eventos',value:summary.events,detail:'Registros válidos',icon:'file',tone:'violet',filters:{syslogRecord:'valid'}},
   {label:'Errores',value:summary.errors,detail:'Severidades 0-3',icon:'error',tone:'pink',filters:{level:'@syslog-errors'}},
   {label:'Avisos',value:summary.warnings,detail:'Severidad 4',icon:'warning',tone:'orange',filters:{level:'WARNING'}},
   {label:'Sin prioridad',value:summary.unknownPriority,detail:'Severidad desconocida',icon:'critical',tone:'purple',filters:{level:'UNKNOWN'}},
 ] as const;
 const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors+b.warnings)??[]));
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{SYSLOG_NAME}</h1>
   <p>Diagnóstico de hosts, servicios y categorías de origen en RFC 3164 y RFC 5424.</p></div><div className="ll-dash-file ll-slg-file"><strong>{file.name}</strong><span>RFC 3164 / 5424 · {formatFileSize(file.size)}</span><span>{summary.hostCount}{summary.untrackedHostEvents?'+':''} hosts identificados</span>{result.invalidLines>0&&<span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen de Syslog">{metrics.map(({filters,...metric})=>
     <div key={metric.label} className="ll-slg-metric"><MetricCard {...metric}/><button type="button" className="ll-slg-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
   <div className="ll-slg-panels">
     <section className="ll-dash-panel ll-slg-wide" aria-label="Incidencias en el tiempo">
       <div className="ll-slg-heading"><div><h2>Incidencias en el tiempo</h2><p>Solo fechas absolutas RFC 5424; no se asigna año ni zona horaria a RFC 3164.</p></div><span>UTC</span></div>
       {summary.trend?<><div className="ll-slg-chart">{summary.trend.buckets.map(b=><button type="button" className="ll-slg-column" key={b.time} disabled={!b.errors&&!b.warnings} aria-label={dt.format(b.time)+': '+b.errors+' errores / '+b.warnings+' avisos'} title={dt.format(b.time)+': '+b.errors+' errores / '+b.warnings+' avisos'}
         onClick={e=>setEditor({trigger:e.currentTarget,filters:{syslogWindow:b.time+':'+(b.time+summary.trend!.stepMs)},windowLabel:dt.format(b.time)+' UTC'})}><i className="ll-slg-error" style={{height:b.errors/peak*100+'%'}}/><i className="ll-slg-warning" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
         <div className="ll-slg-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div><p className="ll-slg-legend"><span><i className="ll-slg-error"/>Errores</span><span><i className="ll-slg-warning"/>Avisos</span></p></>:<p className="ll-dash-empty">No hay incidencias con fecha absoluta.</p>}
       {summary.undated>0&&<p className="ll-dash-note">{nf.format(summary.undated)} eventos sin fecha absoluta; no aparecen en la gráfica.</p>}
       {summary.unknownPriority>0&&<p className="ll-dash-note">{nf.format(summary.unknownPriority)} eventos sin prioridad: no se presume severidad.</p>}
     </section>
     <SyslogIncidentRanking title="Hosts" description="Orígenes ordenados por errores registrados." groups={summary.hosts} omitted={summary.untrackedHostEvents} onOpen={open('host')}/>
     <SyslogIncidentRanking title="Servicios" description="Aplicaciones con incidencias; identificador original." groups={summary.apps} omitted={summary.untrackedAppEvents} onOpen={open('app')}/>
     <SyslogIncidentRanking title="Facilities" description="Categorías de origen según el campo PRI." groups={summary.facilities} onOpen={open('facility')}/>
     <SyslogIncidentRanking title="Severidades" description="Prioridad nativa; no se interpreta texto como nivel." groups={summary.levels} onOpen={open('level')} levelOnly/>
     <section className="ll-dash-panel" aria-label="Variantes de protocolo"><div className="ll-slg-heading"><div><h2>Variantes de protocolo</h2><p>Compara exportaciones modernas y BSD tradicionales.</p></div><span>RFC</span></div>
       <div className="ll-slg-variants">{(['RFC5424','RFC3164'] as const).map(v=><button type="button" key={v} disabled={!(v==='RFC5424'?summary.modern:summary.legacy)} onClick={e=>setEditor({trigger:e.currentTarget,filters:{variant:v}})}><small>{v}</small><strong>{nf.format(v==='RFC5424'?summary.modern:summary.legacy)}</strong><span>Ver registros ›</span></button>)}</div>
     </section>
     <section className="ll-dash-panel" aria-label="Últimas incidencias"><div className="ll-slg-heading"><div><h2>Últimas incidencias</h2><p>Orden del archivo. Metadatos de origen sin mostrar contenido privado.</p></div><span>ÚLTIMAS 6</span></div>
       {summary.recent.length?<ol className="ll-slg-list">{summary.recent.map(g=><li key={g.line}><button type="button" className="ll-slg-row" onClick={e=>setEditor({trigger:e.currentTarget,line:g.line})}><span className="ll-slg-body"><code>{g.host||'Sin host'} · {g.app||'Sin servicio'}</code><small>{g.level} · {g.facility} · {g.msgId||g.variant} · {g.sourceTime}</small></span><strong>Línea {nf.format(g.line)} ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">No hay errores ni avisos.</p>}
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={SYSLOG_NAME} problem={null} totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters} filterChoices={{syslogWindow:editor.filters?.syslogWindow&&editor.windowLabel?[{value:editor.filters.syslogWindow,label:editor.windowLabel}]:[]}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}