import {useMemo,useState} from 'react';
import {wfActionLabels} from '../../../../core/editor/adapters/windowsFirewall.adapter';
import type {EditorFilterValues} from '../../../../core/editor/adapters/types';
import type {WindowsFirewallSummary} from '../../../../core/logs/analysis/windowsFirewallSummary';
import {WINDOWS_FIREWALL_NAME,windowsFirewallActions} from '../../../../core/logs/parsers/windowsFirewall.parser';
import {formatFileSize} from '../../../../core/utils/formatFileSize';
import {LogExplorer} from '../../../explorer/LogExplorer';
import {DashboardHeader} from '../../components/DashboardHeader';
import {DashboardLayout} from '../../components/DashboardLayout';
import {MetricCard} from '../../components/MetricCard';
import type {DashboardProps} from '../../types';
import './WindowsFirewallDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
const nf=new Intl.NumberFormat('es-ES');
const groups=[
 {key:'protocol',filter:'wfProtocol',title:'Protocolos',description:'Protocolo IP literal, incluido identificador numérico.'},
 {key:'direction',filter:'wfDirection',title:'Dirección registrada',description:'SEND / RECEIVE; nunca se deduce de las IP.'},
 {key:'source',filter:'wfSource',title:'IP de origen',description:'Direcciones registradas, no atribución de ataques.'},
 {key:'destination',filter:'wfDestination',title:'IP de destino',description:'Direcciones IPv4 e IPv6 registradas.'},
 {key:'destinationPort',filter:'wfPort',title:'Puertos de destino',description:'Solo valores presentes en el archivo.'},
] as const;
export function WindowsFirewallDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:WindowsFirewallSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const a=summary.actions;
 const cards=[{label:'Registros',value:summary.records,detail:'Registros interpretados',icon:'file',tone:'violet',action:null},
 {label:'Permitidos',value:a.allow,detail:'Acción ALLOW',icon:'trend',tone:'purple',action:'allow'},
 {label:'Descartados',value:a.drop,detail:'Acción DROP',icon:'warning',tone:'orange',action:'drop'},
 {label:'Desconocidos',value:a.unknown,detail:'Sin clasificación de acción',icon:'critical',tone:'pink',action:'unknown'}] as const;
 const filterChoices=useMemo(()=>Object.fromEntries(groups.map(g=>[g.filter,summary.rankings[g.key].map(r=>({value:r.name,label:r.name}))])),[summary.rankings]);
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · RED Y SEGURIDAD</p><h1>{WINDOWS_FIREWALL_NAME}</h1><p>Decisiones registradas por el cortafuegos de Windows, protocolos y endpoints.</p></div><div className="ll-dash-file ll-wf-file"><strong>{file.name}</strong><span>Texto nativo · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
   <section className="ll-dash-metrics" aria-label="Resumen Windows Firewall">{cards.map(({action,...card})=><div className="ll-wf-metric" key={card.label}><MetricCard {...card}/><button type="button" className="ll-wf-action" disabled={!card.value} aria-label={'Ver '+card.label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters:action?{wfAction:action}:undefined})}/></div>)}</section>
   <div className="ll-wf-panels">
    <section className="ll-dash-panel ll-wf-wide" aria-label="Decisiones observadas"><div className="ll-wf-heading"><div><h2>Decisiones observadas</h2><p>Una decisión DROP no acredita un incidente ni una intención maliciosa.</p></div><b>ACTION</b></div>
      <div className="ll-wf-stack">{windowsFirewallActions.filter(k=>a[k]>0).map(k=><button type="button" key={k} className={'ll-wf-'+k} style={{flexGrow:a[k]}} aria-label={'Ver '+wfActionLabels[k]} onClick={e=>setEditor({trigger:e.currentTarget,filters:{wfAction:k}})}/>)}</div>
      <div className="ll-wf-status">{windowsFirewallActions.map(k=><button key={k} type="button" disabled={!a[k]} aria-label={'Filtrar '+wfActionLabels[k]} onClick={e=>setEditor({trigger:e.currentTarget,filters:{wfAction:k}})}><small><i className={'ll-wf-'+k}/>{wfActionLabels[k]}</small><strong>{nf.format(a[k])}</strong></button>)}</div>
    </section>
    {groups.map(g=>{const rows=summary.rankings[g.key],peak=Math.max(1,...rows.map(r=>r.count));return <section className="ll-dash-panel" key={g.key} aria-label={g.title}><div className="ll-wf-heading"><div><h2>{g.title}</h2><p>{g.description}</p></div><b>TOP {rows.length}</b></div>{rows.length?<ol className="ll-wf-rank">{rows.map(r=><li key={r.name}><button type="button" className="ll-wf-rank-row" aria-label={'Ver '+g.title+': '+r.name} onClick={e=>setEditor({trigger:e.currentTarget,filters:{[g.filter]:r.name}})}><span className="ll-wf-rank-body"><code>{r.name}</code><span className="ll-wf-track"><i style={{width:r.count/peak*100+'%'}}/></span></span><strong>{nf.format(r.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}{summary.missing[g.key]>0&&<p className="ll-wf-note">{nf.format(summary.missing[g.key])} registros sin dato.</p>}{summary.omitted[g.key]>0&&<p className="ll-wf-note">Ranking parcial: {nf.format(summary.omitted[g.key])} registros fuera del límite.</p>}</section>;})}
    <section className="ll-dash-panel" aria-label="Tamaño registrado"><div className="ll-wf-heading"><div><h2>Tamaño registrado</h2><p>El campo size puede ser cero; no representa el volumen total real del tráfico.</p></div><b>SIZE</b></div><p className="ll-wf-size">{summary.sizeSamples?nf.format(BigInt(summary.sizeSum))+' B':'Sin datos'}</p><p className="ll-wf-note">{nf.format(summary.sizeSamples)} de {nf.format(summary.records)} registros tienen size.</p></section>
    <section className="ll-dash-panel ll-wf-wide" aria-label="Últimos DROP registrados"><div className="ll-wf-heading"><div><h2>Últimos DROP registrados</h2><p>Orden físico inverso del archivo; se conserva fecha local sin atribuir zona horaria.</p></div><b>DROP</b></div>{summary.latestDrops.length?<ol className="ll-wf-rank">{summary.latestDrops.map(r=><li key={r.line}><button type="button" className="ll-wf-rank-row" aria-label={'Abrir línea '+r.line} onClick={e=>setEditor({trigger:e.currentTarget,line:r.line})}><span className="ll-wf-rank-body"><code>{r.source} &gt; {r.destination} ({r.protocol})</code><small>{r.timestamp} · Línea {nf.format(r.line)}</small></span><strong>Abrir &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">No se han observado registros DROP.</p>}</section>
   </div>
 </DashboardLayout>{editor&&<LogExplorer file={file} formatId={result.format} format={WINDOWS_FIREWALL_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.records} filterChoices={filterChoices} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}</>;
}
