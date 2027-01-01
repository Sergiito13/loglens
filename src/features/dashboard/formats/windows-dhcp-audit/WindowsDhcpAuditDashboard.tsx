import { useState } from 'react';
import { WINDOWS_DHCP_AUDIT_NAME } from '../../../../core/logs/parsers/windowsDhcpAudit.parser';
import { dhcpEventLabel, type DhcpGroup, type WindowsDhcpAuditSummary } from '../../../../core/logs/analysis/windowsDhcpAuditSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './WindowsDhcpAuditDashboard.css';
type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number};
const nf=new Intl.NumberFormat('es-ES');
function Ranking({title,group,filter,open}:{title:string;group:{rows:DhcpGroup[];omitted:number};filter:string;open:(target:Target)=>void}){
 const max=Math.max(1,...group.rows.map(g=>g.count));
 return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-dhcp-note">Frecuencia en el archivo, no estado actual de concesiones.</p>
 {group.rows.length?<ol className="ll-dhcp-list">{group.rows.map(g=><li key={g.name}>
 <button type="button" className="ll-dhcp-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:g.name}})}>
 <span><code>{filter==='eventId'?dhcpEventLabel(g.name):g.name}</code><span className="ll-dhcp-track"><i style={{width:100*g.count/max+'%'}}/></span></span><strong>{nf.format(g.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
 {group.omitted>0&&<p className="ll-dhcp-note">Ranking parcial: {nf.format(group.omitted)} registros fuera del límite.</p>}</section>;
}
export function WindowsDhcpAuditDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:WindowsDhcpAuditSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 return <><DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · RED Y SERVICIOS</p><h1>{WINDOWS_DHCP_AUDIT_NAME}</h1>
 <p>Actividad del servidor DHCP IPv4: códigos de auditoría e identificadores registrados.</p></div><div className="ll-dash-file ll-dhcp-file"><strong>{file.name}</strong><span>CSV nativo · {formatFileSize(file.size)}</span><span>{nf.format(summary.records)} registros interpretados</span></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen DHCP">
 <MetricCard label="Registros" detail="Eventos de auditoría" icon="file" tone="violet" value={summary.records}/>
 <MetricCard label="IPv4 registradas" detail="Registros con dirección" icon="trend" tone="purple" value={summary.withIp}/>
 <MetricCard label="Hosts registrados" detail="Registros con nombre" icon="file" tone="pink" value={summary.withHost}/>
 <MetricCard label="MAC / identificadores" detail="Registros con identificador" icon="file" tone="orange" value={summary.withMac}/>
 </section>
 <section className="ll-dash-panel ll-dhcp-quality"><h2>Lectura del archivo</h2><p className="ll-dhcp-note"><button type="button" className="ll-dash-new" disabled={!result.invalidLines} onClick={e=>setEditor({trigger:e.currentTarget,filters:{dhcpRecord:'invalid'}})}>Sin interpretar: {nf.format(result.invalidLines)}</button>{' '} Las fechas conservan el texto original; no se presupone zona horaria, orden mensual/diario ni siglo. Los identificadores y direcciones son los campos observados, no identidad verificada ni concesiones activas.</p></section>
 <div className="ll-dhcp-panels">
 <Ranking title="IDs de auditoría" group={summary.events} filter="eventId" open={setEditor}/>
 <Ranking title="Direcciones IPv4" group={summary.addresses} filter="ipAddress" open={setEditor}/>
 <Ranking title="Hosts registrados" group={summary.hosts} filter="hostName" open={setEditor}/>
 <Ranking title="MAC / identificadores registrados" group={summary.macs} filter="macAddress" open={setEditor}/>
 <section className="ll-dash-panel ll-dhcp-wide" aria-label="Últimos eventos"><h2>Últimos eventos del archivo</h2><p className="ll-dhcp-note">Orden físico del archivo y fecha literal, sin cronología inferida.</p>
 <div className="ll-dhcp-table" role="region" aria-label="Eventos DHCP" tabIndex={0}><table><thead><tr><th>ID / descripción</th><th>Fecha original</th><th>IPv4</th><th>Línea original</th></tr></thead><tbody>
 {summary.recent.map(event=><tr key={event.line}><td><strong>{event.eventId}</strong><small>{event.description}</small></td><td>{event.sourceTime}</td><td>{event.ipAddress??'Sin dirección'}</td><td><button className="ll-dash-new" type="button" onClick={e=>setEditor({trigger:e.currentTarget,line:event.line})}>Línea {nf.format(event.line)} &gt;</button></td></tr>)}
 </tbody></table></div></section></div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={WINDOWS_DHCP_AUDIT_NAME} problem={null} totalRecords={summary.records} initialLine={editor.line} initialFilters={editor.filters}
 onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}
