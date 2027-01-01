import { useMemo,useState } from 'react';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { Bind9QuerySummary } from '../../../../core/logs/analysis/bind9QuerySummary';
import { BIND9_QUERY_NAME } from '../../../../core/logs/parsers/bind9Query.parser';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './Bind9QueryDashboard.css';
const nf=new Intl.NumberFormat('es-ES');
const groups=[
  {key:'recordType',filter:'bindType',title:'Tipos DNS observados',description:'Tipo de registro solicitado; no es una respuesta.'},
  {key:'domain',filter:'bindDomain',title:'Nombres consultados',description:'Nombre literal en la consulta, sin deduplicar variantes.'},
  {key:'client',filter:'bindClient',title:'Clientes observados',description:'Dirección registrada, no identidad de una persona.'},
  {key:'destination',filter:'bindDestination',title:'Destinos de consulta',description:'Dirección a la que se envió la consulta, no respuesta DNS.'},
] as const;
type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
export function Bind9QueryDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:Bind9QuerySummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const filterChoices=useMemo(()=>Object.fromEntries(groups.map(g=>[g.filter,summary.rankings[g.key].map(r=>({value:r.name,label:r.name}))])),[summary.rankings]);
  const cards=[
    {label:'Consultas',detail:'Registros interpretados',value:summary.records,icon:'file',tone:'violet',filters:{}},
    {label:'TCP',detail:'Bandera T registrada',value:summary.tcp,icon:'trend',tone:'purple',filters:{bindTcp:'tcp'}},
    {label:'Recursión solicitada',detail:'Bandera + (RD)',value:summary.recursionDesired,icon:'trend',tone:'purple',filters:{bindRd:'yes'}},
    {label:'Opción ECS',detail:'Consultas con CLIENT-SUBNET',value:summary.ecs,icon:'file',tone:'violet',filters:null},
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · DNS</p><h1>{BIND9_QUERY_NAME}</h1><p>Consultas DNS recibidas por BIND 9. No se deducen respuestas, bloqueos ni ataques.</p></div><div className="ll-dash-file ll-bind-file"><strong>{file.name}</strong><span>Texto nativo · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen BIND 9">{cards.map(({filters,...card})=><div key={card.label} className="ll-bind-metric"><MetricCard {...card}/>{filters!==null&&<button type="button" className="ll-bind-action" disabled={!card.value} aria-label={'Ver '+card.label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters})}/>}</div>)}</section>
    <div className="ll-bind-panels">{groups.map(g=>{const rows=summary.rankings[g.key],peak=Math.max(1,...rows.map(r=>r.count));return <section className="ll-dash-panel" aria-label={g.title} key={g.key}><div className="ll-bind-heading"><div><h2>{g.title}</h2><p>{g.description}</p></div><b>TOP {rows.length}</b></div>{rows.length?<ol className="ll-bind-rank">{rows.map(row=><li key={row.name}><button type="button" className="ll-bind-rank-row" aria-label={'Ver '+g.title+': '+row.name} onClick={e=>setEditor({trigger:e.currentTarget,filters:{[g.filter]:row.name}})}><span className="ll-bind-rank-body"><code>{row.name}</code><span className="ll-bind-track"><i style={{width:row.count/peak*100+'%'}}/></span></span><strong>{nf.format(row.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}{summary.omitted[g.key]>0&&<p className="ll-bind-note">Ranking parcial: {nf.format(summary.omitted[g.key])} registros fuera del límite.</p>}</section>;})}
    <section className="ll-dash-panel ll-bind-wide"><h2>Calidad temporal</h2><p className="ll-bind-note">{nf.format(summary.explicitZone)} con zona explícita; {nf.format(summary.dated-summary.explicitZone)} con fecha sin zona; {nf.format(summary.records-summary.dated)} sin fecha. No se combinan ambas escalas.</p><p className="ll-bind-note">Las líneas sin interpretar se conservan en el archivo original.</p></section>
    </div>
  </DashboardLayout>{editor&&<LogExplorer file={file} formatId={result.format} format={BIND9_QUERY_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.records} filterChoices={filterChoices} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}</>;
}
