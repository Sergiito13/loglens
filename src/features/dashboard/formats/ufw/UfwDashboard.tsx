import { useState } from 'react';
import { UFW_NAME } from '../../../../core/logs/parsers/ufw.parser';
import type { UfwGroup,UfwSummary } from '../../../../core/logs/analysis/ufwSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './UfwDashboard.css';
type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number};
const nf=new Intl.NumberFormat('es-ES');
const labels={block:'Bloqueado',allow:'Permitido',audit:'Auditoría'};
function Ranking({title,group,filter,open}:{title:string;group:{rows:UfwGroup[];omitted:number};filter:string;open:(target:Target)=>void}){
 const max=Math.max(1,...group.rows.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-ufw-note">Frecuencia en los registros observados.</p>
 {group.rows.length?<ol className="ll-ufw-list">{group.rows.map(g=><li key={g.name}>
 <button type="button" className="ll-ufw-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:g.name}})}>
 <span><code>{g.name}</code><span className="ll-ufw-track"><i style={{width:100*g.count/max+'%'}}/></span></span><strong>{nf.format(g.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
 {group.omitted>0&&<p className="ll-ufw-note">Ranking parcial: {nf.format(group.omitted)} registros fuera del límite.</p>}</section>;
}
export function UfwDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:UfwSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 return <><DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · FIREWALL</p><h1>{UFW_NAME}</h1>
 <p>Tráfico registrado por el firewall: decisiones explícitas, interfaces, protocolos y puertos.</p></div><div className="ll-dash-file ll-ufw-file"><strong>{file.name}</strong><span>Registro del kernel · {formatFileSize(file.size)}</span><span>{nf.format(summary.records)} registros interpretados</span></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen UFW">
 <MetricCard label="Registros" detail="Paquetes observados" icon="file" tone="violet" value={summary.records}/>
 <MetricCard label="Bloqueados" detail="BLOCK / LIMIT BLOCK" icon="file" tone="orange" value={summary.actions.block}/>
 <MetricCard label="Permitidos" detail="ALLOW explícito" icon="trend" tone="purple" value={summary.actions.allow}/>
 <MetricCard label="Auditoría" detail="Sin decisión inferida" icon="file" tone="pink" value={summary.actions.audit}/>
 </section>
 <section className="ll-dash-panel ll-ufw-quality"><h2>Lectura del archivo</h2><p className="ll-ufw-note">IPv4: {nf.format(summary.v4)} · IPv6: {nf.format(summary.v6)} · Sin instante UTC declarado: {nf.format(summary.undated)} · <button type="button" className="ll-dash-new" disabled={!result.invalidLines} onClick={e=>setEditor({trigger:e.currentTarget,filters:{ufwAction:'invalid'}})}>Sin interpretar: {nf.format(result.invalidLines)}</button></p><p className="ll-ufw-note">No son flujos únicos ni ataques confirmados. El nivel de logging y su limitación de frecuencia afectan la visibilidad; AUDIT no equivale a bloqueo ni permiso. No se infiere zona horaria.</p></section>
 <div className="ll-ufw-panels">
 <Ranking title="Protocolos registrados" group={summary.protocol} filter="ufwProtocol" open={setEditor}/>
 <Ranking title="Puertos de destino" group={summary.destinationPort} filter="ufwPort" open={setEditor}/>
 <Ranking title="Interfaces de entrada" group={summary.inInterface} filter="ufwIn" open={setEditor}/>
 <Ranking title="Interfaces de salida" group={summary.outInterface} filter="ufwOut" open={setEditor}/>
 <Ranking title="IP de origen" group={summary.source} filter="ufwSrc" open={setEditor}/>
 <Ranking title="IP de destino" group={summary.destination} filter="ufwDst" open={setEditor}/>
 <section className="ll-dash-panel ll-ufw-wide" aria-label="Últimos registros"><h2>Últimos registros del archivo</h2><p className="ll-ufw-note">Orden físico del archivo y fecha literal, sin cronología inferida.</p>
 <div className="ll-ufw-table" role="region" aria-label="Registros UFW" tabIndex={0}><table><thead><tr><th>Decisión registrada</th><th>Fecha original</th><th>Origen</th><th>Destino</th><th>Protocolo / puerto destino</th><th>Línea original</th></tr></thead><tbody>
 {summary.recent.map(event=><tr key={event.line}><td>{labels[event.action]}</td><td>{event.sourceTime??'Sin fecha'}</td><td>{event.source}</td><td>{event.destination}</td><td>{event.protocol} / {event.destinationPort??'—'}</td><td><button className="ll-dash-new" type="button" onClick={e=>setEditor({trigger:e.currentTarget,line:event.line})}>Línea {nf.format(event.line)} &gt;</button></td></tr>)}
 </tbody></table></div></section></div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={UFW_NAME} problem={null} totalRecords={summary.records} initialLine={editor.line} initialFilters={editor.filters}
 onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}
