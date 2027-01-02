import { useState } from 'react';
import { POSTFIX_NAME, POSTFIX_CATEGORIES, type PostfixCategory } from '../../../../core/logs/parsers/postfix.parser';
import type { PostfixGroup, PostfixSummary } from '../../../../core/logs/analysis/postfixSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './PostfixDashboard.css';

type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number};
const nf=new Intl.NumberFormat('es-ES');
function Ranking({title,group,filter,open}:{title:string;group:{rows:PostfixGroup[];omitted:number};filter:string;open:(target:Target)=>void}){
 const max=Math.max(1,...group.rows.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-postfix-note">Frecuencia en los registros observados, no mensajes únicos.</p>
 {group.rows.length?<ol className="ll-postfix-list">{group.rows.map(g=><li key={g.name}>
 <button type="button" className="ll-postfix-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:g.name}})}>
 <span><code>{g.name}</code><span className="ll-postfix-track"><i style={{width:100*g.count/max+'%'}}/></span></span><strong>{nf.format(g.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
 {group.omitted>0&&<p className="ll-postfix-note">Ranking parcial: {nf.format(group.omitted)} registros fuera del límite.</p>}</section>;
}
export function PostfixDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:PostfixSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 return <><DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · CORREO</p><h1>{POSTFIX_NAME}</h1>
 <p>Actividad registrada por Postfix: estados de entrega, rechazos, avisos y procesos de correo.</p></div><div className="ll-dash-file ll-postfix-file"><strong>{file.name}</strong><span>Registro del correo · {formatFileSize(file.size)}</span><span>{nf.format(summary.records)} registros interpretados</span></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen Postfix">
 <MetricCard label="Registros" detail="Eventos registrados" icon="file" tone="violet" value={summary.records}/>
 <MetricCard label="Entregas sent" detail="Estado explícito" icon="trend" tone="purple" value={summary.categories.sent}/>
 <MetricCard label="Diferidos" detail="Estado deferred" icon="file" tone="orange" value={summary.categories.deferred}/>
 <MetricCard label="Rebotados" detail="Estado bounced" icon="file" tone="pink" value={summary.categories.bounced}/>
 </section>
 <section className="ll-dash-panel ll-postfix-quality"><h2>Lectura del archivo</h2><p className="ll-postfix-note">Entregas con estado reconocido: {nf.format(summary.deliveryRecords)} · Sin instante UTC declarado: {nf.format(summary.undated)} · <button type="button" className="ll-dash-new" disabled={!result.invalidLines} onClick={e=>setEditor({trigger:e.currentTarget,filters:{postfixCategory:'invalid'}})}>Sin interpretar: {nf.format(result.invalidLines)}</button></p><p className="ll-postfix-note">No son mensajes únicos ni prueban que el correo se haya leído. Reintentos y distintos destinatarios pueden compartir un Queue ID; un rechazo no acredita un ataque. Las fechas sin año y zona se mantienen literales.</p></section>
 <div className="ll-postfix-panels">
 <section className="ll-dash-panel" aria-label="Estados y diagnósticos"><h2>Estados y diagnósticos</h2><p className="ll-postfix-note">Cada registro cuenta en una categoría observada.</p>
 <ol className="ll-postfix-list">{Object.entries(POSTFIX_CATEGORIES).map(([category,label])=><li key={category}><button type="button" className="ll-postfix-row" disabled={!summary.categories[category as PostfixCategory]} onClick={e=>setEditor({trigger:e.currentTarget,filters:{postfixCategory:category}})}><span>{label}</span><strong>{nf.format(summary.categories[category as PostfixCategory])} &gt;</strong></button></li>)}</ol></section>
 <Ranking title="Procesos Postfix" group={summary.process} filter="postfixProcess" open={setEditor}/>
 <Ranking title="Queue ID registrados" group={summary.queueId} filter="postfixQueue" open={setEditor}/>
 <Ranking title="Códigos DSN" group={summary.dsn} filter="postfixDsn" open={setEditor}/>
 <Ranking title="Hosts registrados" group={summary.host} filter="postfixHost" open={setEditor}/>
 <section className="ll-dash-panel ll-postfix-wide" aria-label="Últimos registros"><h2>Últimos registros del archivo</h2><p className="ll-postfix-note">Orden físico del archivo y fecha literal, sin cronología inferida.</p>
 <div className="ll-postfix-table" role="region" aria-label="Registros Postfix" tabIndex={0}><table><thead><tr><th>Tipo observado</th><th>Fecha original</th><th>Proceso</th><th>Queue ID</th><th>DSN</th><th>Línea original</th></tr></thead><tbody>
 {summary.recent.map(event=><tr key={event.line}><td>{POSTFIX_CATEGORIES[event.category]}</td><td>{event.sourceTime??'Sin fecha'}</td><td>{event.process}</td><td>{event.queueId??'-'}</td><td>{event.dsn??'-'}</td><td><button className="ll-dash-new" type="button" onClick={e=>setEditor({trigger:e.currentTarget,line:event.line})}>Línea {nf.format(event.line)} &gt;</button></td></tr>)}
 </tbody></table></div></section></div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={POSTFIX_NAME} problem={null} totalRecords={summary.records} initialLine={editor.line} initialFilters={editor.filters}
 onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}
