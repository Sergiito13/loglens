import { useState } from 'react';
import { SURICATA_EVE_NAME } from '../../../../core/logs/parsers/suricataEve.parser';
import type { EveRanking, SuricataEveSummary } from '../../../../core/logs/analysis/suricataEveSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { buildEveActivity } from './eveActivity';
import './SuricataEveDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
type Open=(target:Target)=>void;
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const display=(value:string)=>value==='unknown'?'No consta':value;
const priorityName=(value:string)=>value==='unknown'?'Sin prioridad registrada':'Prioridad '+value;
const periods=[['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h'],['lastWeek','7 días']] as const;

function Ranking({title,description,ranking,filter,open,format=display}:{title:string;description:string;ranking:EveRanking;filter:string;open:Open;format?:(value:string)=>string}){
  const max=Math.max(1,...ranking.rows.map(group=>group.count));
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-eve-sub">{description}</p>
    {ranking.rows.length?<ol className="ll-eve-list">{ranking.rows.map(group=>
      <li key={group.name}><button type="button" className="ll-eve-row" onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:group.name},line:group.firstLine})}>
        <span><code>{format(group.name)}</code><span className="ll-eve-track">
          <i className="ll-eve-alert" style={{width:group.alerts/max*100+'%'}}/>
          <i className="ll-eve-other" style={{width:(group.count-group.alerts)/max*100+'%'}}/>
        </span></span><strong>{nf.format(group.count)} &gt;</strong></button>
        {group.alerts>0&&group.count!==group.alerts?<button type="button" className="ll-eve-small" aria-label={'Ver alertas de '+group.name}
          onClick={e=>open({trigger:e.currentTarget,filters:{[filter]:group.name,eveRecord:'alert'}})}>{nf.format(group.alerts)} alertas</button>:null}
      </li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
    {!!ranking.omitted&&<p className="ll-dash-note">{nf.format(ranking.omitted)} registros de claves fuera del límite; ranking parcial, totales completos.</p>}
  </section>;
}
function Activity({temporal,open}:{temporal:DashboardProps['result']['temporal'];open:Open}){
  const [period,setPeriod]=useState<(typeof periods)[number][0]>('all');
  const graph=buildEveActivity(temporal?.[period]);
  const peak=Math.max(1,...graph.map(row=>row.priorityOne+row.alerts+row.other));
  return <section className="ll-dash-panel ll-eve-wide" aria-label="Actividad EVE UTC">
    <div className="ll-eve-heading"><div><h2>Actividad IDS / IPS</h2><p className="ll-eve-sub">Registros y alertas nativas de la captura. Prioridad 1 destacada; huecos temporales incluidos (UTC).</p></div>
      <div className="ll-eve-periods">{periods.map(([id,label])=><button type="button" key={id} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div></div>
    {graph.length?<><div className="ll-eve-chart">{graph.map(row=>{
      const label=dt.format(row.start)+' UTC · '+nf.format(row.priorityOne)+' P1 / '+nf.format(row.alerts)+' otras alertas / '+nf.format(row.other)+' registros sin alerta';
      return <button type="button" key={row.start} className="ll-eve-column" aria-label={label} title={label} disabled={!row.priorityOne&&!row.alerts&&!row.other}
        onClick={e=>open({trigger:e.currentTarget,filters:{eveWindow:row.start+':'+row.end},windowLabel:label})}>
        <i className="ll-eve-other" style={{height:row.other/peak*100+'%'}}/><i className="ll-eve-alert" style={{height:row.alerts/peak*100+'%'}}/>
        <i className="ll-eve-P1" style={{height:row.priorityOne/peak*100+'%'}}/></button>;})}</div>
      <div className="ll-eve-axis"><time>{dt.format(graph[0].start)} UTC</time><span>{nf.format((graph[0].end-graph[0].start)/1000)} s / tramo</span><time>{dt.format(graph.at(-1)!.end)} UTC</time></div>
      <p className="ll-eve-legend"><i className="ll-eve-P1"/>Prioridad 1 <i className="ll-eve-alert"/>Otras alertas <i className="ll-eve-other"/>Registros sin alerta</p>
      <details className="ll-eve-data"><summary>Ver datos del gráfico</summary><table><thead><tr><th>Tramo UTC</th><th>P1</th><th>Otras alertas</th><th>Sin alerta</th></tr></thead>
        <tbody>{graph.map(row=><tr key={row.start}><th scope="row">{dt.format(row.start)}</th><td>{nf.format(row.priorityOne)}</td><td>{nf.format(row.alerts)}</td><td>{nf.format(row.other)}</td></tr>)}</tbody></table></details>
    </>:<p className="ll-dash-empty">Sin registros en este intervalo.</p>}
  </section>;
}
export function SuricataEveDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:SuricataEveSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const metrics=[
    {label:'Registros EVE',value:summary.events,detail:'Eventos físicos válidos',icon:'file',tone:'violet',filters:{eveRecord:'valid'}},
    {label:'Alertas detectadas',value:summary.alerts,detail:'event_type = alert',icon:'warning',tone:'orange',filters:{eveRecord:'alert'}},
    {label:'Prioridad 1',value:summary.priorityOne,detail:'Prioridad nativa más alta',icon:'critical',tone:'pink',filters:{eveSeverity:'1'}},
    {label:'Alertas blocked',value:summary.ruleBlocked,detail:'Acción explícita de alerta',icon:'error',tone:'purple',filters:{eveAction:'blocked'}},
  ] as const;
  const ranks=[
    {title:'Tipos de evento',description:'Alertas, flujos y telemetría diferenciados por event_type.',ranking:summary.eventTypes,filter:'eveType'},
    {title:'Prioridades IDS / IPS',description:'Valor numérico de alert.severity (1 es la prioridad más alta); no inferido.',ranking:summary.priorities,filter:'eveSeverity',format:priorityName},
    {title:'Firmas de alerta',description:'Coincidencias literales de alert.signature; no son ataques confirmados.',ranking:summary.signatures,filter:'eveSignature'},
    {title:'Categorías de alerta',description:'Clasificación nativa de la regla, sin clasificar nombres automáticamente.',ranking:summary.categories,filter:'eveCategory'},
    {title:'IP de origen',description:'Eventos físicos por IP registrada; rosa = alertas, violeta = resto.',ranking:summary.sources,filter:'eveSource'},
    {title:'IP de destino',description:'IP registrada, no identidad de una persona ni dirección de un ataque.',ranking:summary.destinations,filter:'eveDestination'},
    {title:'Protocolos',description:'Protocolo de transporte explícito en el registro.',ranking:summary.protocols,filter:'eveProtocol'},
    {title:'Flujos correlacionados',description:'Mismo flow_id exacto en este archivo; incluye telemetría y alertas. No cuenta sesiones únicas entre archivos.',ranking:summary.flows,filter:'eveFlowId'},
  ];
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO · SEGURIDAD DE RED</p><h1>{SURICATA_EVE_NAME}</h1>
      <p>Alertas de reglas IDS/IPS, tráfico observado, prioridades y correlación de flujo. Análisis local; ninguna alerta equivale por sí sola a un ataque confirmado.</p></div>
      <div className="ll-dash-file ll-eve-file"><strong>{file.name}</strong><span>JSON nativo · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen Suricata EVE">{metrics.map(({filters,...metric})=>
      <div className="ll-eve-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-eve-action" disabled={!metric.value}
        aria-label={'Ver '+metric.label} onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
    <div className="ll-eve-panels">
      <Activity temporal={result.temporal} open={setEditor}/>
      <Ranking title="Acciones de regla" description="Solo alert.action. allowed o blocked no determinan por sí solos la decisión final sobre el paquete." ranking={summary.actions} filter="eveAction" open={setEditor}/>
      <Ranking title="Veredicto del paquete" description="Solo verdict.action explícito (en alertas). Puede diferir de la acción de la regla." ranking={summary.verdicts} filter="eveVerdict" open={setEditor}/>
      {ranks.map(rank=><Ranking key={rank.filter} {...rank} open={setEditor}/>)}
      <section className="ll-dash-panel ll-eve-wide" aria-label="Cobertura de telemetría"><h2>Contexto observado</h2><p className="ll-eve-sub">Registros sin alerta y registros con identificador de flujo exacto; se cuentan por separado, pueden solaparse.</p>
        <div className="ll-eve-context">{[{label:'Registros sin alerta',count:summary.nonAlerts,filter:'other'},{label:'Registros con flow_id',count:summary.eventsWithFlow,filter:'with-flow'}].map(item=><button key={item.filter} type="button" disabled={!item.count} onClick={event=>setEditor({trigger:event.currentTarget,filters:{eveRecord:item.filter}})}>
          <small>{item.label}</small><strong>{nf.format(item.count)}</strong></button>)}</div>
      </section>
      <section className="ll-dash-panel ll-eve-wide" aria-label="Últimas alertas"><h2>Últimas alertas registradas</h2><p className="ll-eve-sub">UTC normalizada. Abre la línea física original o todos los registros del flow_id sin asumir causalidad.</p>
        {summary.latestAlerts.length?<div className="ll-eve-alert-list">{summary.latestAlerts.map(alert=><div key={alert.line} className="ll-eve-alert-item">
          <button type="button" className="ll-eve-row ll-eve-alert-row" onClick={event=>setEditor({trigger:event.currentTarget,line:alert.line})}>
            <b className={alert.priority==='1'?'ll-eve-priority-1':''}>{priorityName(alert.priority)}</b>
            <span><code>{alert.signature}</code><small>{alert.timestamp??'Sin fecha'} · SID {alert.signatureId??'—'} · {alert.source} → {alert.destination}</small>
              <small>{alert.category} · Regla: {display(alert.action)} · Veredicto: {display(alert.verdict)}</small></span><strong>Línea {nf.format(alert.line)} &gt;</strong></button>
          {alert.flowId&&<button type="button" className="ll-eve-flow-link" onClick={event=>setEditor({trigger:event.currentTarget,filters:{eveFlowId:alert.flowId!}})}>Ver flow_id {alert.flowId}</button>}
        </div>)}</div>:<p className="ll-dash-empty">No se registraron alertas.</p>}
      </section>
      <p className="ll-dash-note ll-eve-wide">Los rankings muestran hasta ocho claves (500 retenidas por dimensión). Una regla coincidente, una acción blocked o un evento sin alerta no prueban por sí solos un incidente, una conexión única, ni un estado de seguridad actual.</p>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={SURICATA_EVE_NAME} problem={null} totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{eveSeverity:[...new Set(['1','2','3','unknown',...summary.priorities.rows.map(row=>row.name)])].map(value=>({value,label:priorityName(value)})),
      eveWindow:editor.filters?.eveWindow&&editor.windowLabel?[{value:editor.filters.eveWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
