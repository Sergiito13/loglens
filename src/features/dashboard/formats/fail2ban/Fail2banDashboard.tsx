import { useMemo, useState } from 'react';
import { fail2banLabels } from '../../../../core/editor/adapters/fail2ban.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { Fail2banSummary } from '../../../../core/logs/analysis/fail2banSummary';
import { FAIL2BAN_NAME, fail2banCategories } from '../../../../core/logs/parsers/fail2ban.parser';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './Fail2banDashboard.css';
const nf=new Intl.NumberFormat('es-ES');
const specs=[
 {key:'jail',filter:'fail2banJail',title:'Jails registrados',subtitle:'Coincidencias y acciones observadas por jail.'},
 {key:'subject',filter:'fail2banSubject',title:'Identificadores registrados',subtitle:'Valores registrados por Fail2ban; no identidad verificada.'},
 {key:'module',filter:'fail2banModule',title:'Módulos del daemon',subtitle:'Distribución de registros por módulo.'},
] as const;
type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
export function Fail2banDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:Fail2banSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const open=(trigger:HTMLButtonElement,filters:EditorFilterValues)=>setEditor({trigger,filters});
 const filterChoices=useMemo(()=>Object.fromEntries(specs.map(s=>[s.filter,summary.rankings[s.key].map(r=>({value:r.name,label:r.name}))])),[summary.rankings]);
 const metrics=[
 {label:'Registros',value:summary.records,detail:'Líneas reconocidas',icon:'file',tone:'violet',category:null},
 {label:'Coincidencias Found',value:summary.categories.found,detail:'No intentos únicos',icon:'warning',tone:'orange',category:'found'},
 {label:'Avisos Ban',value:summary.categories.ban,detail:'Acciones registradas',icon:'trend',tone:'purple',category:'ban'},
 {label:'Avisos Unban',value:summary.categories.unban,detail:'Acciones registradas',icon:'trend',tone:'violet',category:'unban'},
 ] as const;
 return <>
 <DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{FAIL2BAN_NAME}</h1><p>Coincidencias, bloqueos y desbloqueos registrados por el daemon.</p></div><div className="ll-dash-file ll-f2b-file"><strong>{file.name}</strong><span>Fail2ban nativo · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
 <section className="ll-dash-metrics">{metrics.map(({category,...metric})=><div key={metric.label} className="ll-f2b-metric"><MetricCard {...metric}/><button type="button" className="ll-f2b-action" disabled={!metric.value} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>open(e.currentTarget,category?{fail2banCategory:category}:{})}/></div>)}</section>
 <div className="ll-f2b-panels">
 <section className="ll-dash-panel ll-f2b-wide"><div className="ll-f2b-heading"><div><h2>Eventos observados</h2><p>No se deducen ataques, éxito del firewall ni bloqueos vigentes. Una coincidencia Found no acredita un intento único.</p></div><b>EVENTOS</b></div>
 <div className="ll-f2b-stack">{fail2banCategories.filter(c=>summary.categories[c]).map(c=><button type="button" className={'ll-f2b-'+c} key={c} style={{flexGrow:summary.categories[c]}} aria-label={'Ver '+fail2banLabels[c]} onClick={e=>open(e.currentTarget,{fail2banCategory:c})}/>)}</div>
 <div className="ll-f2b-status">{fail2banCategories.map(c=><button type="button" key={c} disabled={!summary.categories[c]} onClick={e=>open(e.currentTarget,{fail2banCategory:c})}><small><i className={'ll-f2b-'+c}/>{fail2banLabels[c]}</small><strong>{nf.format(summary.categories[c])}</strong></button>)}</div></section>
 {specs.map(s=><section className="ll-dash-panel" key={s.key}><div className="ll-f2b-heading"><div><h2>{s.title}</h2><p>{s.subtitle}</p></div><b>{s.key.toUpperCase()}</b></div>
 {summary.rankings[s.key].length?<ol className="ll-f2b-rank">{summary.rankings[s.key].map(row=><li key={row.name}><button className="ll-f2b-rank-row" type="button" onClick={e=>open(e.currentTarget,{[s.filter]:row.name})}><span className="ll-f2b-rank-body"><code>{row.name}</code>{row.events&&<small>Found {nf.format(row.events.found)} · Ban {nf.format(row.events.ban)} · Unban {nf.format(row.events.unban)} · Otros {nf.format(row.count-row.events.found-row.events.ban-row.events.unban)}</small>}<span className="ll-f2b-track"><i style={{width:row.count/summary.rankings[s.key][0].count*100+'%'}}/></span></span><strong>{nf.format(row.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin valores registrados.</p>}
 <p className="ll-f2b-note">{nf.format(summary.missing[s.key])} sin dato{summary.omitted[s.key]>0?' · Ranking parcial: '+nf.format(summary.omitted[s.key])+' registros fuera del límite':''}</p></section>)}
 <section className="ll-dash-panel"><div className="ll-f2b-heading"><div><h2>Últimos eventos del archivo</h2><p>Orden físico de registro. Abrir la línea original.</p></div><b>EVENTOS</b></div>
 {summary.recent.length?<ol className="ll-f2b-rank">{summary.recent.map(row=><li key={row.line}><button type="button" className="ll-f2b-rank-row" onClick={e=>setEditor({trigger:e.currentTarget,line:row.line})}><span className="ll-f2b-rank-body"><code>{fail2banLabels[row.category]} · {row.jail} · {row.subject}</code><small>{row.timestamp} · Línea {row.line}</small></span><strong>&gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin eventos reconocidos.</p>}</section>
 <section className="ll-dash-panel ll-f2b-wide"><h2>Calidad temporal y alcance</h2><p className="ll-f2b-note">Hora de registro sin zona declarada: no se presume UTC ni se reconstruye el estado del firewall.</p><p className="ll-f2b-note">Las líneas sin interpretar se conservan en el archivo original.</p></section>
 </div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={FAIL2BAN_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.records} filterChoices={filterChoices} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}
