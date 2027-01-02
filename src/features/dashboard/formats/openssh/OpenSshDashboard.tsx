import { useState } from 'react';
import { OPENSSH_NAME } from '../../../../core/logs/parsers/openssh.parser';
import type { SshGroup, OpenSshSummary } from '../../../../core/logs/analysis/opensshSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import '../ufw/UfwDashboard.css';
type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number};
const nf=new Intl.NumberFormat('es-ES');
const labels={accepted:'Aceptado',failed:'Fallido',invalid:'Usuario inválido',closed:'Conexión cerrada',partial:'Parcial',postponed:'Pospuesto'};
function Ranking({title,group,filter,open}:{title:string;group:{rows:SshGroup[];omitted:number};filter:string;open:(target:Target)=>void}){
 const max=Math.max(1,...group.rows.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-ufw-note">Frecuencia en los registros observados.</p>
 {group.rows.length?<ol className="ll-ufw-list">{group.rows.map(g=><li key={g.name}>
 <button type="button" className="ll-ufw-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:g.name}})}>
 <span><code>{g.name}</code><span className="ll-ufw-track"><i style={{width:100*g.count/max+'%'}}/></span></span><strong>{nf.format(g.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
 {group.omitted>0&&<p className="ll-ufw-note">Ranking parcial: {nf.format(group.omitted)} registros fuera del límite.</p>}</section>;
}
export function OpenSshDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:OpenSshSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 return <><DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · AUTENTICACIÓN</p><h1>{OPENSSH_NAME}</h1>
 <p>Resultados de autenticación y cierres explícitos registrados por OpenSSH.</p></div><div className="ll-dash-file ll-ufw-file"><strong>{file.name}</strong><span>Registro SSH · {formatFileSize(file.size)}</span><span>{nf.format(summary.records)} registros interpretados</span></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen OpenSSH">
 <MetricCard label="Registros" detail="Eventos observados" icon="file" tone="violet" value={summary.records}/>
 <MetricCard label="Aceptados" detail="Accepted explícito" icon="trend" tone="purple" value={summary.events.accepted}/>
 <MetricCard label="Fallidos" detail="Failed explícito" icon="file" tone="orange" value={summary.events.failed}/>
 <MetricCard label="Usuario inválido" detail="Evento Invalid user" icon="file" tone="pink" value={summary.events.invalid}/>
 </section>
 <section className="ll-dash-panel ll-ufw-quality"><h2>Lectura del archivo</h2><p className="ll-ufw-note">IPv4: {nf.format(summary.v4)} · IPv6: {nf.format(summary.v6)} · Sin instante UTC declarado: {nf.format(summary.undated)} · <button type="button" className="ll-dash-new" disabled={!result.invalidLines} onClick={e=>setEditor({trigger:e.currentTarget,filters:{sshEvent:'invalid-line'}})}>Sin interpretar: {nf.format(result.invalidLines)}</button></p><p className="ll-ufw-note">No son ataques, sesiones únicas ni estado actual. No se infiere zona horaria.</p><div className="ll-ufw-list">{Object.entries(labels).map(([event,label])=><button key={event} className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget,filters:{sshEvent:event}})}>{label}: {nf.format(summary.events[event as keyof typeof labels])}</button>)} <button className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget,filters:{sshPreauth:'yes'}})}>preauth: {nf.format(summary.preauth)}</button></div></section>
 <div className="ll-ufw-panels">
 <Ranking title="Métodos registrados" group={summary.method} filter="sshMethod" open={setEditor}/>
 <Ranking title="IPs de origen" group={summary.source} filter="sshSource" open={setEditor}/>
 <Ranking title="Usuarios registrados" group={summary.user} filter="sshUser" open={setEditor}/>
 <Ranking title="Puertos de origen" group={summary.sourcePort} filter="sshPort" open={setEditor}/>
 <Ranking title="Hosts registrados" group={summary.host} filter="sshHost" open={setEditor}/>
 <section className="ll-dash-panel ll-ufw-wide" aria-label="Últimos registros"><h2>Últimos registros del archivo</h2><p className="ll-ufw-note">Orden físico del archivo y fecha literal, sin cronología inferida.</p>
 <div className="ll-ufw-table" role="region" aria-label="Registros SSH" tabIndex={0}><table><thead><tr><th>Evento</th><th>Fecha original</th><th>Origen</th><th>Usuario</th><th>Método</th><th>Línea original</th></tr></thead><tbody>
 {summary.recent.map(event=><tr key={event.line}><td>{labels[event.event]}{event.preauth?' · preauth':''}</td><td>{event.sourceTime??'Sin fecha'}</td><td>{event.source}:{event.sourcePort}</td><td>{event.user??'—'}</td><td>{event.method??'—'}</td><td><button className="ll-dash-new" type="button" onClick={e=>setEditor({trigger:e.currentTarget,line:event.line})}>Línea {nf.format(event.line)} &gt;</button></td></tr>)}
 </tbody></table></div></section></div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={OPENSSH_NAME} problem={null} totalRecords={summary.records} initialLine={editor.line} initialFilters={editor.filters}
 onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}