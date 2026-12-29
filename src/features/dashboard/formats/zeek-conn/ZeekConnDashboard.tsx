import { useMemo, useState } from 'react';
import { zeekCategoryLabels } from '../../../../core/editor/adapters/zeekConn.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { ZeekConnSummary, ZeekRank } from '../../../../core/logs/analysis/zeekConnSummary';
import { ZEEK_CATEGORIES, ZEEK_CONN_NAME } from '../../../../core/logs/parsers/zeekConn.parser';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './ZeekConnDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
type Open=(trigger:HTMLButtonElement,filters:EditorFilterValues)=>void;
const nf=new Intl.NumberFormat('es-ES');
const decimals=new Intl.NumberFormat('es-ES',{maximumFractionDigits:2});
const rankSpecs=[
  {key:'state',filter:'zeekState',title:'Estados de conexión',subtitle:'Estados nativos, no alertas ni gravedad inferida.',tag:'CONN_STATE'},
  {key:'protocol',filter:'zeekProtocol',title:'Protocolos',subtitle:'Transporte comunicado por Zeek.',tag:'PROTO'},
  {key:'service',filter:'zeekService',title:'Servicios registrados',subtitle:'Combinaciones de servicios detectados, sin deducirlos del puerto.',tag:'SERVICE'},
  {key:'originHost',filter:'zeekOrigin',title:'Orígenes con más conexiones',subtitle:'Direcciones IP de inicio observadas.',tag:'ORIG_H'},
  {key:'responder',filter:'zeekResponder',title:'Destinos más frecuentes',subtitle:'Dirección y puerto del respondedor.',tag:'RESP_H:P'},
  {key:'respPort',filter:'zeekPort',title:'Puertos de destino',subtitle:'Puerto del respondedor; en ICMP representa el código.',tag:'RESP_P'},
] as const;
function size(value:bigint){
  const units=['B','KiB','MiB','GiB','TiB','PiB','EiB'];
  let unit=0,base=1n;
  while(unit<units.length-1&&value>=base*1024n){unit++;base*=1024n;}
  const tenths=(value*10n+base/2n)/base;
  return unit===0?nf.format(value)+' B':nf.format(tenths/10n)+(tenths%10n?','+String(tenths%10n):'')+' '+units[unit];
}
function Ranked({title,subtitle,tag,items,missing,omitted,filter,open}:{title:string;subtitle:string;tag:string;items:ZeekRank[];missing:number;omitted:number;filter:string;open:Open}){
  const peak=Math.max(1,...items.map(item=>item.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-zc-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><b>{tag}</b></div>
    {items.length?<ol className="ll-zc-rank">{items.map(item=><li key={item.name}>
      <button className="ll-zc-rank-row" type="button" aria-label={'Ver '+title+': '+item.name+' ('+nf.format(item.count)+')'} onClick={e=>open(e.currentTarget,{[filter]:item.name})}>
        <span className="ll-zc-rank-body"><code>{item.name}</code><span className="ll-zc-track"><i style={{width:item.count/peak*100+'%'}}/></span></span><strong>{nf.format(item.count)} <span aria-hidden="true">›</span></strong>
      </button></li>)}</ol>:<p className="ll-dash-empty">Sin valores registrados.</p>}
    {missing>0&&<p className="ll-zc-note">{nf.format(missing)} registros sin dato.</p>}
    {omitted>0&&<p className="ll-zc-note">Ranking parcial: {nf.format(omitted)} registros fuera del límite.</p>}
  </section>;
}
export function ZeekConnDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:ZeekConnSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const open:Open=(trigger,filters)=>setEditor({trigger,filters});
  const filterChoices=useMemo(()=>Object.fromEntries(rankSpecs.map(spec=>[spec.filter,summary.rankings[spec.key].map(row=>({value:row.name,label:row.name}))])),[summary.rankings]);
  const payload=BigInt(summary.counters.origBytes.sum)+BigInt(summary.counters.respBytes.sum);
  const metrics=[
    {label:'Conexiones',value:summary.connections,detail:'Registros válidos',icon:'file',tone:'violet',enabled:summary.connections>0,filter:'all'},
    {label:'Incompletas / interrumpidas',value:summary.incomplete,detail:'Estado observado, no alertas IDS',icon:'warning',tone:'orange',enabled:summary.incomplete>0,filter:'incomplete'},
    {label:'Payload observado',value:summary.payloadRecords?size(payload):'Sin datos',detail:nf.format(summary.payloadRecords)+' con bytes registrados',icon:'download',tone:'purple',enabled:summary.payloadRecords>0,filter:'payload'},
    {label:'Duración p95',value:summary.p95Seconds===null?'Sin datos':decimals.format(summary.p95Seconds)+' s',detail:'Estimación · '+nf.format(summary.durationSamples)+' muestras',icon:'trend',tone:'violet',enabled:summary.durationSamples>0,filter:'timed'},
  ] as const;
  const traffic=[
    {key:'origBytes',label:'Payload de origen',bytes:true},
    {key:'respBytes',label:'Payload de respuesta',bytes:true},
    {key:'origPackets',label:'Paquetes de origen',bytes:false},
    {key:'respPackets',label:'Paquetes de respuesta',bytes:false},
    {key:'missedBytes',label:'Bytes de contenido perdidos',bytes:true},
  ] as const;
  return <>
    <DashboardLayout>
      <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
      <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{ZEEK_CONN_NAME}</h1>
        <p>Observabilidad de red · conexiones, estados, endpoints y tráfico medido por Zeek.</p></div>
        <div className="ll-dash-file ll-zc-file"><strong>{file.name}</strong><span>Conn::Info · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div>
      </section>
      <section className="ll-dash-metrics" aria-label="Resumen de Zeek">{metrics.map(({enabled,filter,...metric})=>
        <div key={metric.label} className="ll-zc-metric"><MetricCard {...metric}/><button type="button" className="ll-zc-action" disabled={!enabled} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>open(e.currentTarget,{zeekRecord:filter})}/></div>)}
      </section>
      <div className="ll-zc-panels">
        <section className="ll-dash-panel ll-zc-wide" aria-label="Resultados observados"><div className="ll-zc-heading"><div><h2>Resultados observados</h2><p>Clasificación descriptiva de conn_state. No presupone éxito de una aplicación ni presencia de ataques.</p></div><b>FLUJOS</b></div>
          <div className="ll-zc-stack">{ZEEK_CATEGORIES.filter(key=>summary.categories[key]>0).map(key=><button type="button" key={key} className={'ll-zc-'+key} style={{flexGrow:summary.categories[key]}} title={zeekCategoryLabels[key]+': '+summary.categories[key]} aria-label={'Ver '+zeekCategoryLabels[key]} onClick={e=>open(e.currentTarget,{zeekCategory:key})}/>)}</div>
          <div className="ll-zc-status">{ZEEK_CATEGORIES.map(key=><button type="button" key={key} disabled={!summary.categories[key]} aria-label={'Filtrar '+zeekCategoryLabels[key]} onClick={e=>open(e.currentTarget,{zeekCategory:key})}><small><i className={'ll-zc-'+key}/>{zeekCategoryLabels[key]}</small><strong>{nf.format(summary.categories[key])}</strong></button>)}</div>
        </section>
        {rankSpecs.map(spec=><Ranked key={spec.key} title={spec.title} subtitle={spec.subtitle} tag={spec.tag} items={summary.rankings[spec.key]} missing={summary.missing[spec.key]} omitted={summary.omitted[spec.key]} filter={spec.filter} open={open}/>)}
        <section className="ll-dash-panel" aria-label="Tráfico observado"><div className="ll-zc-heading"><div><h2>Tráfico observado</h2><p>Sumas de valores presentes. Ausencia no equivale a cero; payload no incluye cabeceras.</p></div><b>COBERTURA</b></div>
          <div className="ll-zc-traffic">{traffic.map(({key,label,bytes})=>{const stat=summary.counters[key],sum=BigInt(stat.sum);return <button key={key} type="button" disabled={!stat.samples} aria-label={'Ver '+label} onClick={e=>open(e.currentTarget,{zeekRecord:key})}>
            <span>{label}<small>{nf.format(stat.samples)} de {nf.format(summary.connections)} registros</small></span><strong title={nf.format(sum)}>{stat.samples?(bytes?size(sum):nf.format(sum)):'Sin datos'}</strong></button>;})}</div>
          <p className="ll-zc-note">{nf.format(summary.packetRecords)} conexiones con algún contador de paquetes.</p>
        </section>
        <section className="ll-dash-panel" aria-label="Conexiones más largas"><div className="ll-zc-heading"><div><h2>Conexiones más largas</h2><p>Duración registrada, no latencia de respuesta. Salto a la línea exacta.</p></div><b>DURATION</b></div>
          {summary.longest.length?<ol className="ll-zc-rank">{summary.longest.map(item=><li key={item.line}><button type="button" className="ll-zc-rank-row" aria-label={'Abrir línea '+item.line} onClick={e=>setEditor({trigger:e.currentTarget,line:item.line})}><span className="ll-zc-rank-body"><code>{item.origin} → {item.responder}</code><small>UID {item.uid} · Línea {nf.format(item.line)}</small></span><strong>{decimals.format(item.duration)} s ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin duraciones registradas.</p>}
        </section>
      </div>
    </DashboardLayout>
    {editor&&<LogExplorer file={file} formatId={result.format} format={ZEEK_CONN_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.connections} filterChoices={filterChoices}
      onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
