import { useState } from 'react';
import { PFSENSE_FILTERLOG_NAME } from '../../../../core/logs/parsers/pfsenseFilterlog.parser';
import { firewallActions, type FirewallGroup, type PfsenseFilterlogSummary } from '../../../../core/logs/analysis/pfsenseFilterlogSummary';
import { firewallActionLabels } from '../../../../core/editor/adapters/pfsenseFilterlog.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './PfsenseFilterlogDashboard.css';

type Target={trigger:HTMLButtonElement;filters?:EditorFilterValues;line?:number;windowLabel?:string};
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});
const cards=[
  {field:'valid',label:'Registros',detail:'Paquetes registrados',icon:'file',tone:'violet'},
  {field:'pass',label:'Permitidos',detail:'Decisión pass',icon:'trend',tone:'purple'},
  {field:'block',label:'Bloqueados',detail:'Decisión block',icon:'warning',tone:'pink'},
  {field:'reject',label:'Rechazados',detail:'Decisión reject explícita',icon:'critical',tone:'orange'},
] as const;
function Ranking({title,description,group,filter,open}:{title:string;description:string;group:{rows:FirewallGroup[];omitted:number};filter:string;open:(target:Target)=>void}){
  const max=Math.max(1,...group.rows.map(g=>g.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-pf-heading"><div><h2>{title}</h2><p>{description}</p></div><span>TOP {group.rows.length}</span></div>
    {group.rows.length?<ol className="ll-pf-list">{group.rows.map(g=><li key={g.name}>
      <button type="button" className="ll-pf-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:g.name}})}
        aria-label={title+': '+g.name+' · '+g.count+' registros'}>
        <span className="ll-pf-rank-label"><code>{g.name}</code><span className="ll-pf-track"><i style={{width:g.denied/max*100+'%'}}/><b style={{width:(g.count-g.denied)/max*100+'%'}}/></span></span>
        <span className="ll-pf-row-count"><strong>{nf.format(g.count)} ›</strong><small>{nf.format(g.denied)} denegados</small></span>
      </button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
    {group.omitted>0&&<p className="ll-dash-note">Ranking parcial: {nf.format(group.omitted)} registros con claves fuera del límite de 500.</p>}
  </section>;
}
export function PfsenseFilterlogDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:PfsenseFilterlogSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const a=summary.actions, denied=a.block+a.reject;
  const peak=Math.max(1,...(summary.trend?.buckets.map(b=>firewallActions.reduce((sum,key)=>sum+b.counts[key],0))??[]));
  const groups=[
    ['Reglas · Tracker','Identificador persistente de la regla observada, no número de regla global.',summary.tracker,'pfTracker'],
    ['Interfaces','Interfaz de red que registró el paquete.',summary.iface,'pfInterface'],
    ['IP de origen','Orígenes con más denegaciones observadas, no prueba de ataque.',summary.source,'pfSource'],
    ['IP de destino','Destinos de los paquetes registrados.',summary.destination,'pfDestination'],
    ['Puertos de destino','Solo TCP/UDP con puerto registrado. Puerto 0 se conserva.',summary.destinationPort,'pfPort'],
    ['Protocolos','Transporte o protocolo IP registrado.',summary.protocol,'pfProtocol'],
    ['Dirección','Tráfico entrante o saliente según el registro.',summary.direction,'pfDirection'],
    ['Motivos de registro','Motivo literal emitido por el filtro.',summary.reason,'pfReason'],
  ] as const;
  const valid=summary.records;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · RED Y SEGURIDAD</p><h1>{PFSENSE_FILTERLOG_NAME}</h1>
      <p>Tráfico observado por el cortafuegos, decisiones, reglas y puntos de conexión.</p></div>
      <div className="ll-dash-file ll-pf-file"><strong>{file.name}</strong><span>CSV nativo · {formatFileSize(file.size)}</span><span>{nf.format(valid)} registros interpretados</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen del cortafuegos">{cards.map(({field,label,...metric})=>{
      const value=field==='valid'?valid:a[field];return <div key={field} className="ll-pf-metric"><MetricCard label={label} {...metric} value={value}
        percentage={field==='valid'||!valid?undefined:100*value/valid}/><button type="button" className="ll-pf-overlay" disabled={!value} aria-label={'Ver '+label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters:{pfAction:field}})}/></div>;
    })}</section>
    <section className="ll-dash-panel ll-pf-quality" aria-label="Cobertura y calidad del análisis">
      <div><h2>Lectura del archivo</h2><p>Un paquete denegado no implica incidente ni intención maliciosa.</p></div>
      <div className="ll-pf-quality-actions">
        {(['4','6'] as const).map(v=><button type="button" key={v} disabled={!(v==='4'?summary.v4:summary.v6)} onClick={e=>setEditor({trigger:e.currentTarget,filters:{pfVersion:v}})}><small>IPv{v}</small><strong>{nf.format(v==='4'?summary.v4:summary.v6)} ›</strong></button>)}
        <button type="button" disabled={!a.unknown} onClick={e=>setEditor({trigger:e.currentTarget,filters:{pfAction:'unknown'}})}><small>Acción desconocida</small><strong>{nf.format(a.unknown)} ›</strong></button>
        <button type="button" disabled={!result.invalidLines} onClick={e=>setEditor({trigger:e.currentTarget,filters:{pfAction:'invalid'}})}><small>Sin interpretar</small><strong>{nf.format(result.invalidLines)} ›</strong></button>
      </div>
    </section>
    <div className="ll-pf-panels">
      <section className="ll-dash-panel ll-pf-wide" aria-label="Decisiones en el tiempo">
        <div className="ll-pf-heading"><div><h2>Decisiones en el tiempo</h2><p>UTC solo con fechas absolutas RFC 5424; no se presume año ni zona de los registros BSD o CSV.</p></div><span>UTC</span></div>
        {summary.trend?<><div className="ll-pf-chart">{summary.trend.buckets.map(b=>{
          const total=firewallActions.reduce((n,key)=>n+b.counts[key],0);
          const detail=dt.format(b.time)+' UTC · '+firewallActions.map(key=>firewallActionLabels[key]+': '+nf.format(b.counts[key])).join(' · ');
          return <button type="button" key={b.time} disabled={!total} title={detail} aria-label={detail}
            onClick={e=>setEditor({trigger:e.currentTarget,filters:{pfWindow:b.time+':'+(b.time+summary.trend!.stepMs)},windowLabel:dt.format(b.time)+' UTC'})}>
            {firewallActions.map(key=><i key={key} className={'ll-pf-'+key} style={{height:100*b.counts[key]/peak+'%'}}/>)}</button>;
        })}</div><div className="ll-pf-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/60000)} min / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div>
        <div className="ll-pf-legend">{firewallActions.map(key=><span key={key}><i className={'ll-pf-'+key}/>{firewallActionLabels[key]}</span>)}</div></>:<p className="ll-dash-empty">Sin fechas absolutas para representar el tráfico.</p>}
        {summary.undated>0&&<p className="ll-dash-note">{nf.format(summary.undated)} registros sin fecha absoluta no aparecen en la gráfica.</p>}
      </section>
      {groups.map(([title,description,group,filter])=><Ranking key={filter} title={title} description={description} group={group} filter={filter} open={setEditor}/>)}
      <section className="ll-dash-panel ll-pf-wide" aria-label="Últimas denegaciones">
        <div className="ll-pf-heading"><div><h2>Últimas denegaciones registradas</h2><p>Orden físico del archivo, no cronología inferida. Total: {nf.format(denied)}.</p></div><span>ÚLTIMAS {summary.latestDenied.length}</span></div>
        {summary.latestDenied.length?<div className="ll-pf-table" role="region" aria-label="Paquetes denegados" tabIndex={0}><table><thead><tr><th>Decisión / interfaz</th><th>Origen</th><th>Destino</th><th>Protocolo / regla</th><th>Línea original</th></tr></thead><tbody>
          {summary.latestDenied.map(e=><tr key={e.line}><td><strong className={'ll-pf-tag-'+e.action}>{firewallActionLabels[e.action]}</strong><small>{e.iface} · {e.direction} · {e.sourceTime??'Sin fecha'}</small></td>
            <td><code>{e.source}</code><small>{e.sourcePort===null?'Sin puerto':'Puerto '+e.sourcePort}</small></td>
            <td><code>{e.destination}</code><small>{e.destinationPort===null?'Sin puerto':'Puerto '+e.destinationPort}</small></td><td>{e.protocol}<small>Tracker {e.tracker}</small></td>
            <td><button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget,line:e.line})}>Línea {nf.format(e.line)} ›</button></td></tr>)}
        </tbody></table></div>:<p className="ll-dash-empty">No se han observado decisiones block ni reject.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={PFSENSE_FILTERLOG_NAME} problem={null} totalRecords={valid}
    initialLine={editor.line} initialFilters={editor.filters} filterChoices={{pfWindow:editor.filters?.pfWindow&&editor.windowLabel?[{value:editor.filters.pfWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
