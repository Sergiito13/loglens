import { useState } from 'react';
import { MODSECURITY_NAME } from '../../../../core/logs/parsers/modsecurity.parser';
import type { ModsecurityRank,ModsecuritySummary } from '../../../../core/logs/analysis/modsecuritySummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import '../suricata-eve/SuricataEveDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
const nf=new Intl.NumberFormat('es-ES');
function Ranking({title,rank,filter,open}:{title:string;rank:ModsecurityRank;filter:string;open:(target:Target)=>void}){
  const max=Math.max(1,...rank.rows.map(row=>row.count));
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2>
    <p className="ll-eve-sub">Transacciones observadas; cada clave se cuenta una vez por transacción.</p>
    {rank.rows.length?<ol className="ll-eve-list">{rank.rows.map(row=><li key={row.name}><button className="ll-eve-row" type="button" onClick={e=>open({trigger:e.currentTarget,line:row.firstLine,filters:{[filter]:row.name}})}>
      <span><code>{row.name}</code><span className="ll-eve-track"><i className="ll-eve-other" style={{width:row.count/max*100+'%'}}/></span></span><strong>{nf.format(row.count)} &gt;</strong>
    </button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
    {!!rank.omitted&&<p className="ll-dash-note">Ranking parcial: {nf.format(rank.omitted)} observaciones de claves fuera del límite.</p>}
  </section>;
}
export function ModsecurityDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:ModsecuritySummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const metrics=[
    {label:'Transacciones',value:summary.transactions,detail:'Registros de auditoría válidos',icon:'file',tone:'violet',filters:{modsecRecord:'valid'}},
    {label:'Con mensajes de regla',value:summary.withMessages,detail:'Transacciones con mensajes observados',icon:'warning',tone:'orange',filters:{modsecRecord:'messages'}},
    {label:'Mensajes de regla',value:summary.messages,detail:'Entradas de mensajes; pueden repetirse',icon:'trend',tone:'purple',filters:{modsecRecord:'messages'}},
    {label:'Interrupciones explícitas',value:summary.interrupted,detail:'is_interrupted = true',icon:'critical',tone:'pink',filters:{modsecInterrupted:'true'}}
  ] as const;
  const ranks=[{title:'ID de regla',rank:summary.rules,filter:'modsecRule'},{title:'Severidad nativa (0 = mayor)',rank:summary.severities,filter:'modsecSeverity'},{title:'IP cliente',rank:summary.sources,filter:'modsecSource'},{title:'Métodos HTTP',rank:summary.methods,filter:'modsecMethod'},{title:'Estados HTTP',rank:summary.statuses,filter:'modsecStatus'}];
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button className="ll-dash-new" type="button" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · AUDITORÍA WAF</p><h1>{MODSECURITY_NAME}</h1>
      <p>Transacciones, mensajes de reglas y estado HTTP. Una coincidencia de regla o un HTTP 403 no demuestran por sí solos un ataque ni un bloqueo.</p></div>
      <div className="ll-dash-file ll-eve-file"><strong>{file.name}</strong><span>JSON nativo · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen ModSecurity">{metrics.map(({filters,...metric})=>
      <div className="ll-eve-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-eve-action" disabled={!metric.value} aria-label={'Ver '+metric.label} onClick={e=>setEditor({trigger:e.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
    <div className="ll-eve-panels">
      {ranks.map(rank=><Ranking key={rank.filter} {...rank} open={setEditor}/>)}
      <section className="ll-dash-panel ll-eve-wide"><h2>Cobertura de auditoría</h2><p className="ll-eve-sub">La configuración de auditoría puede omitir secciones. Ausencia de dato no significa ausencia de actividad.</p><div className="ll-eve-context">
      <button type="button" disabled={!summary.messageUnknown} onClick={e=>setEditor({trigger:e.currentTarget,filters:{modsecRecord:'unknown'}})}><small>Sin sección de mensajes</small><strong>{nf.format(summary.messageUnknown)}</strong></button>
      <button type="button" disabled={!summary.interruptionUnknown} onClick={e=>setEditor({trigger:e.currentTarget,filters:{modsecInterrupted:'unknown'}})}><small>Sin dato de interrupción</small><strong>{nf.format(summary.interruptionUnknown)}</strong></button>
      </div></section>
      <section className="ll-dash-panel ll-eve-wide"><h2>Últimas líneas registradas</h2><p className="ll-eve-sub">Orden del archivo. Fechas de origen sin zona horaria asignada.</p>
      {summary.recent.map(row=><button type="button" className="ll-eve-row" key={row.line} onClick={e=>setEditor({trigger:e.currentTarget,line:row.line})}><span><code>{row.timestamp??'Sin fecha'}</code><small>Mensajes: {row.messages??'No consta'} · Interrupción: {row.interrupted===null?'No consta':row.interrupted?'Sí':'No'}</small></span><strong>Línea {nf.format(row.line)} &gt;</strong></button>)}</section>
      <p className="ll-dash-note ll-eve-wide">Sin cuerpos, cabeceras, URI ni detalles de coincidencias en estadísticas o informes. El editor permite consultar el original local; la exportación anonimizada omite campos libres. Rankings de hasta ocho claves (máximo 500 por dimensión).</p>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={MODSECURITY_NAME} problem={null} totalRecords={summary.transactions} initialLine={editor.line} initialFilters={editor.filters} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
