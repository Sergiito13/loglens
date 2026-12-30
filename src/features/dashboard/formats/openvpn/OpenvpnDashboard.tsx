import { useMemo, useState } from 'react';
import { openvpnLabels } from '../../../../core/editor/adapters/openvpn.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { OpenvpnSummary } from '../../../../core/logs/analysis/openvpnSummary';
import { OPENVPN_NAME, openvpnCategories } from '../../../../core/logs/parsers/openvpn.parser';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './OpenvpnDashboard.css';
const nf=new Intl.NumberFormat('es-ES');
const specs=[
 {key:'reason',filter:'openvpnReason',title:'Motivos observados',subtitle:'Diagnósticos y motivos nativos, no incidentes deduplicados.'},
 {key:'username',filter:'openvpnUsername',title:'Usuarios autenticados o consultados',subtitle:'Sólo valores explícitos de las líneas de autenticación.'},
 {key:'peer',filter:'openvpnPeer',title:'Identificadores de peer',subtitle:'Nombre de peer o CN comunicado, no identidad verificada.'},
 {key:'endpoint',filter:'openvpnEndpoint',title:'Endpoints observados',subtitle:'Origen y puerto del prefijo de registro.'},
] as const;
type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
export function OpenvpnDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:OpenvpnSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const open=(trigger:HTMLButtonElement,filters:EditorFilterValues)=>setEditor({trigger,filters});
 const filterChoices=useMemo(()=>Object.fromEntries(specs.map(s=>[s.filter,summary.rankings[s.key].map(r=>({value:r.name,label:r.name}))])),[summary.rankings]);
 const metrics=[
 {label:'Registros',value:summary.records,detail:'Líneas reconocidas',icon:'file',tone:'violet',category:null},
 {label:'Inicios de conexión',value:summary.categories.connection,detail:'Peer Connection Initiated',icon:'trend',tone:'purple',category:'connection'},
 {label:'Fallos de autenticación',value:summary.categories.authFailure,detail:'Registros, no intentos únicos',icon:'warning',tone:'orange',category:'authFailure'},
 {label:'Errores TLS',value:summary.categories.tlsError,detail:'Errores explícitos',icon:'warning',tone:'orange',category:'tlsError'},
 ] as const;
 return <>
 <DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{OPENVPN_NAME}</h1><p>Diagnóstico de VPN · autenticación, conexión y errores del servidor.</p></div><div className="ll-dash-file ll-ov-file"><strong>{file.name}</strong><span>OpenVPN Community · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
 <section className="ll-dash-metrics">{metrics.map(({category,...metric})=><div key={metric.label} className="ll-ov-metric"><MetricCard {...metric}/><button type="button" className="ll-ov-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>open(e.currentTarget,category?{openvpnCategory:category}:{})}/></div>)}</section>
 <div className="ll-ov-panels">
 <section className="ll-dash-panel ll-ov-wide"><div className="ll-ov-heading"><div><h2>Eventos observados</h2><p>No se reconstruyen sesiones ni se deducen ataques. Una sesión puede generar varias líneas.</p></div><b>EVENTOS</b></div>
 <div className="ll-ov-stack">{openvpnCategories.filter(c=>summary.categories[c]).map(c=><button type="button" className={'ll-ov-'+c} key={c} style={{flexGrow:summary.categories[c]}} aria-label={'Ver '+openvpnLabels[c]} onClick={e=>open(e.currentTarget,{openvpnCategory:c})}/>)}</div>
 <div className="ll-ov-status">{openvpnCategories.map(c=><button type="button" key={c} disabled={!summary.categories[c]} onClick={e=>open(e.currentTarget,{openvpnCategory:c})}><small><i className={'ll-ov-'+c}/>{openvpnLabels[c]}</small><strong>{nf.format(summary.categories[c])}</strong></button>)}</div></section>
 {specs.map(s=><section className="ll-dash-panel" key={s.key}><div className="ll-ov-heading"><div><h2>{s.title}</h2><p>{s.subtitle}</p></div><b>{s.key.toUpperCase()}</b></div>
 {summary.rankings[s.key].length?<ol className="ll-ov-rank">{summary.rankings[s.key].map(row=><li key={row.name}><button className="ll-ov-rank-row" type="button" onClick={e=>open(e.currentTarget,{[s.filter]:row.name})}><span className="ll-ov-rank-body"><code>{row.name}</code><span className="ll-ov-track"><i style={{width:row.count/summary.rankings[s.key][0].count*100+'%'}}/></span></span><strong>{nf.format(row.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin valores registrados.</p>}
 <p className="ll-ov-note">{nf.format(summary.missing[s.key])} sin dato{summary.omitted[s.key]>0?' · Ranking parcial: '+nf.format(summary.omitted[s.key])+' fuera del límite':''}</p></section>)}
 <section className="ll-dash-panel"><div className="ll-ov-heading"><div><h2>Últimos fallos en el archivo</h2><p>Orden físico de registro. Abrir la línea original.</p></div><b>ERRORES</b></div>
 {summary.latestErrors.length?<ol className="ll-ov-rank">{summary.latestErrors.map(row=><li key={row.line}><button type="button" className="ll-ov-rank-row" onClick={e=>setEditor({trigger:e.currentTarget,line:row.line})}><span className="ll-ov-rank-body"><code>{row.reason}</code><small>{row.timestamp} · Línea {row.line}</small></span><strong>&gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin fallos registrados.</p>}</section>
 <section className="ll-dash-panel"><h2>Calidad temporal</h2><p className="ll-ov-note">{nf.format(summary.explicitZone)} con zona explícita (UTC); {nf.format(summary.records-summary.explicitZone)} sin zona declarada. No se combinan ambas escalas.</p><p className="ll-ov-note">Las líneas sin interpretar se conservan en el archivo original.</p></section>
 </div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={OPENVPN_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.records} filterChoices={filterChoices} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}