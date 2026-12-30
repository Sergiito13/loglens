import { useMemo,useState } from 'react';
import { ftLabels,ftRankLabels } from '../../../../core/editor/adapters/fortigateTraffic.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { FT_RANK_KEYS,FT_COUNTERS,type FortigateTrafficSummary } from '../../../../core/logs/analysis/fortigateTrafficSummary';
import { FORTIGATE_CATEGORIES,FORTIGATE_TRAFFIC_NAME } from '../../../../core/logs/parsers/fortigateTraffic.parser';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './FortigateTrafficDashboard.css';
type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues};
const nf=new Intl.NumberFormat('es-ES');
const counterLabels={sentBytes:'Bytes enviados',receivedBytes:'Bytes recibidos',sentPackets:'Paquetes enviados',receivedPackets:'Paquetes recibidos'};
function size(value:bigint){
 const units=['B','KiB','MiB','GiB','TiB','PiB','EiB'];let unit=0,base=1n;
 while(unit<units.length-1&&value>=base*1024n){unit++;base*=1024n;}
 const tenths=(value*10n+base/2n)/base;
 return unit===0?nf.format(value)+' B':nf.format(tenths/10n)+(tenths%10n?','+String(tenths%10n):'')+' '+units[unit];
}
export function FortigateTrafficDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:FortigateTrafficSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const open=(trigger:HTMLButtonElement,filters:EditorFilterValues)=>setEditor({trigger,filters});
 const filterChoices=useMemo(()=>Object.fromEntries(FT_RANK_KEYS.map(key=>['ft-'+key,summary.rankings[key].map(row=>({value:row.name,label:row.name}))])),[summary.rankings]);
 const bytes=BigInt(summary.counters.sentBytes.sum)+BigInt(summary.counters.receivedBytes.sum);
 const metrics=[
 {label:'Registros de tráfico',value:summary.records,detail:'Eventos válidos, no sesiones únicas',icon:'file',tone:'violet',enabled:summary.records>0,filters:{ftRecord:'all'}},
 {label:'Denegaciones explícitas',value:summary.categories.denied,detail:'Solo action=deny',icon:'warning',tone:'orange',enabled:summary.categories.denied>0,filters:{ftCategory:'denied'}},
 {label:'Bytes registrados',value:summary.bytesRecords?size(bytes):'Sin datos',detail:nf.format(summary.bytesRecords)+' registros con contadores',icon:'download',tone:'purple',enabled:summary.bytesRecords>0,filters:{ftRecord:'bytes'}},
 {label:'Bloqueos UTM',value:summary.utmBlocks,detail:'utmaction=block · independiente de action',icon:'warning',tone:'violet',enabled:summary.utmBlocks>0,filters:{ftRecord:'utm'}}
 ] as const;
 return <>
 <DashboardLayout>
 <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
 <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{FORTIGATE_TRAFFIC_NAME}</h1><p>Diagnóstico de firewall · políticas, acciones, interfaces y contadores de red.</p></div>
 <div className="ll-dash-file ll-ft-file"><strong>{file.name}</strong><span>Traffic · {formatFileSize(file.size)}</span><button type="button" disabled={!result.invalidLines} onClick={e=>open(e.currentTarget,{ftRecord:'invalid'})}>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</button></div></section>
 <section className="ll-dash-metrics" aria-label="Resumen FortiOS">{metrics.map(({enabled,filters,...metric})=><div key={metric.label} className="ll-ft-metric"><MetricCard {...metric}/><button type="button" className="ll-ft-action" disabled={!enabled} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>open(e.currentTarget,filters as EditorFilterValues)}/></div>)}</section>
 <div className="ll-ft-panels">
 <section className="ll-dash-panel ll-ft-wide" aria-label="Resultados observados"><div className="ll-ft-heading"><div><h2>Resultados observados</h2><p>Close y timeout son permitidos; reset y fallos no representan denegaciones. No se infieren ataques.</p></div><b>ACTION</b></div>
 <div className="ll-ft-stack">{FORTIGATE_CATEGORIES.filter(k=>summary.categories[k]>0).map(k=><button type="button" key={k} className={'ll-ft-'+k} style={{flexGrow:summary.categories[k]}} aria-label={'Ver '+ftLabels[k]} title={ftLabels[k]+': '+summary.categories[k]} onClick={e=>open(e.currentTarget,{ftCategory:k})}/>)}</div>
 <div className="ll-ft-status">{FORTIGATE_CATEGORIES.map(k=><button type="button" key={k} disabled={!summary.categories[k]} aria-label={'Filtrar '+ftLabels[k]} onClick={e=>open(e.currentTarget,{ftCategory:k})}><small><i className={'ll-ft-'+k}/>{ftLabels[k]}</small><strong>{nf.format(summary.categories[k])}</strong></button>)}</div></section>
 {FT_RANK_KEYS.map(key=>{const rows=summary.rankings[key],peak=Math.max(1,...rows.map(x=>x.count));return <section className="ll-dash-panel" aria-label={ftRankLabels[key]} key={key}><div className="ll-ft-heading"><div><h2>{ftRankLabels[key]}</h2><p>Frecuencia y denegaciones explícitas, por registro.</p></div><b>{key.toUpperCase()}</b></div>
 {rows.length?<ol className="ll-ft-rank">{rows.map(item=><li key={item.name}><button className="ll-ft-rank-row" type="button" aria-label={'Ver '+ftRankLabels[key]+': '+item.name+' ('+item.count+')'} onClick={e=>open(e.currentTarget,{['ft-'+key]:item.name})}><span className="ll-ft-rank-body"><code>{item.name}</code><span className="ll-ft-track"><i style={{width:item.count/peak*100+'%'}}/><em style={{width:item.denied/peak*100+'%'}}/></span><small>{nf.format(item.denied)} denegados</small></span><strong>{nf.format(item.count)} &gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin valores registrados.</p>}
 {summary.missing[key]>0&&<p className="ll-ft-note">{nf.format(summary.missing[key])} sin dato.</p>}{summary.omitted[key]>0&&<p className="ll-ft-note">Ranking parcial: {nf.format(summary.omitted[key])} fuera del límite.</p>}</section>;})}
 <section className="ll-dash-panel" aria-label="Contadores de tráfico"><div className="ll-ft-heading"><div><h2>Contadores registrados</h2><p>Sumas observadas. No deduplican sesiones o contadores acumulativos; ausencia no equivale a cero.</p></div><b>BYTES / PKT</b></div><div className="ll-ft-traffic">{FT_COUNTERS.map(k=>{const s=summary.counters[k];return <button key={k} disabled={!s.samples} type="button" onClick={e=>open(e.currentTarget,{ftRecord:k})}><span>{counterLabels[k]}<small>{nf.format(s.samples)} de {nf.format(summary.records)} registros</small></span><strong title={nf.format(BigInt(s.sum))}>{s.samples?(k.endsWith('Bytes')?size(BigInt(s.sum)):nf.format(BigInt(s.sum))):'Sin datos'}</strong></button>;})}</div><p className="ll-ft-note">{nf.format(summary.absoluteRecords)} registros con hora absoluta; sin zona explícita no se supone UTC.</p></section>
 <section className="ll-dash-panel" aria-label="Últimas denegaciones"><div className="ll-ft-heading"><div><h2>Últimas denegaciones</h2><p>Últimos registros en orden físico del archivo; salto a línea exacta.</p></div><b>DENY</b></div>{summary.deniedExamples.length?<ol className="ll-ft-rank">{[...summary.deniedExamples].reverse().map(x=><li key={x.line}><button type="button" className="ll-ft-rank-row" aria-label={'Abrir línea '+x.line} onClick={e=>setEditor({trigger:e.currentTarget,line:x.line})}><span className="ll-ft-rank-body"><code>{x.source??'—'} → {x.destination??'—'}</code><small>{x.policy??'Sin política'} · línea {nf.format(x.line)}</small></span><strong>&gt;</strong></button></li>)}</ol>:<p className="ll-dash-empty">Sin denegaciones.</p>}</section>
 </div></DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={FORTIGATE_TRAFFIC_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.records} filterChoices={filterChoices} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}