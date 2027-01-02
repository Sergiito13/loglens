import { useState } from 'react';
import { SQUID_NAME } from '../../../../core/logs/parsers/squid.parser';
import type { SquidGroup,SquidSummary } from '../../../../core/logs/analysis/squidSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './SquidDashboard.css';
type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number};
const nf=new Intl.NumberFormat('es-ES');
function Ranking({title,group,filter,open}:{title:string;group:{rows:SquidGroup[];omitted:number};filter:string;open:(target:Target)=>void}){
 const max=Math.max(1,...group.rows.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-squid-note">Frecuencia en los registros observados.</p>
 {group.rows.length?<ol className="ll-squid-list">{group.rows.map(g=><li key={g.name}>
 <button type="button" className="ll-squid-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:g.name}})}>
 <span><code>{filter==='squidStatus'?g.name.padStart(3,'0'):g.name}</code><span className="ll-squid-track"><i style={{width:100*g.count/max+'%'}}/></span></span><strong>{nf.format(g.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
 {group.omitted>0&&<p className="ll-squid-note">Ranking parcial: {nf.format(group.omitted)} registros fuera del límite.</p>}</section>;
}
export function SquidDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:SquidSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 return <><DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · PROXY</p><h1>{SQUID_NAME}</h1>
 <p>Tráfico registrado por Squid: resultado, duración, bytes y código observado.</p></div><div className="ll-dash-file ll-squid-file"><strong>{file.name}</strong><span>Formato nativo · {formatFileSize(file.size)}</span><span>{nf.format(summary.records)} registros interpretados</span></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen Squid">
 <MetricCard label="Registros" detail="Operaciones registradas" icon="file" tone="violet" value={summary.records}/>
 <MetricCard label="Etiqueta HIT" detail="Etiqueta explícita" icon="trend" tone="purple" value={summary.hits}/>
 <MetricCard label="Etiqueta MISS" detail="Etiqueta explícita" icon="file" tone="pink" value={summary.misses}/>
 <MetricCard label="Etiqueta DENIED" detail="Etiqueta explícita" icon="warning" tone="orange" value={summary.denied}/>
 <MetricCard label="Bytes entregados" detail="Incluye cabeceras; no tamaño neto" icon="download" tone="violet" value={summary.bytes}/>
 <MetricCard label="Duración media" detail="ms enteros de operación" icon="trend" tone="purple" value={summary.avgMs}/>
 <MetricCard label="Duración máxima" detail="ms de operación" icon="trend" tone="pink" value={summary.maxMs}/>
 <MetricCard label="Códigos 4xx / 5xx" detail="Códigos registrados" icon="error" tone="orange" value={nf.format(summary.status4xx)+' / '+nf.format(summary.status5xx)}/>
 </section>
 <section className="ll-dash-panel ll-squid-quality"><h2>Lectura del archivo</h2><p className="ll-squid-note">Sin código (000): {nf.format(summary.statusUnknown)} · Código no estándar 6xx: {nf.format(summary.statusOther)} · <button type="button" className="ll-dash-new" disabled={!result.invalidLines} onClick={e=>setEditor({trigger:e.currentTarget,filters:{squidRecord:'invalid'}})}>Sin interpretar: {nf.format(result.invalidLines)}</button></p><p className="ll-squid-note">No son ataques ni sesiones únicas. Los resultados son etiquetas de Squid, no una prueba del estado actual de la caché. La duración corresponde a la operación registrada, no a la latencia aislada del origen. 000 significa código no disponible; 6xx no es HTTP estándar.</p></section>
 <div className="ll-squid-panels">
 <Ranking title="Etiquetas de resultado" group={summary.resultTag} filter="squidTag" open={setEditor}/>
 <Ranking title="Códigos registrados" group={summary.status} filter="squidStatus" open={setEditor}/>
 <Ranking title="Métodos registrados" group={summary.method} filter="squidMethod" open={setEditor}/>
 <Ranking title="Cliente" group={summary.client} filter="squidClient" open={setEditor}/>
 <Ranking title="Jerarquías registradas" group={summary.hierarchy} filter="squidHierarchy" open={setEditor}/>
 <Ranking title="Tipos de contenido" group={summary.mediaType} filter="squidMedia" open={setEditor}/>
 <section className="ll-dash-panel ll-squid-wide" aria-label="Últimos registros"><h2>Últimos registros del archivo</h2><p className="ll-squid-note">Orden físico del archivo; instante UTC registrado al final de la operación.</p>
 <div className="ll-squid-table" role="region" aria-label="Registros Squid" tabIndex={0}><table><thead><tr><th>Fecha UTC</th><th>Cliente</th><th>Resultado / código</th><th>Método</th><th>Duración (ms)</th><th>Bytes</th><th>Línea original</th></tr></thead><tbody>
 {summary.recent.map(event=><tr key={event.line}><td>{event.timestamp}</td><td>{event.client??'-'}</td><td>{event.resultTag}/{String(event.status).padStart(3,'0')}</td><td>{event.method}</td><td>{nf.format(event.elapsedMs)}</td><td>{nf.format(event.bytes)}</td><td><button className="ll-dash-new" type="button" onClick={e=>setEditor({trigger:e.currentTarget,line:event.line})}>Línea {nf.format(event.line)} &gt;</button></td></tr>)}
 </tbody></table></div></section></div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={SQUID_NAME} problem={null} totalRecords={summary.records} initialLine={editor.line} initialFilters={editor.filters}
 onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}
