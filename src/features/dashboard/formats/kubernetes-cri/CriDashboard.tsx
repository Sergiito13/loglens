import { useState } from 'react';
import { CRI_NAME } from '../../../../core/logs/parsers/cri.parser';
import type { CriSummary } from '../../../../core/logs/analysis/criSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './CriDashboard.css';

type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
const nf=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
const streams=['stdout','stderr'] as const;
const periods=[['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h']] as const;

export function CriDashboard({file,result,summary,onNewFile}:DashboardProps & {summary:CriSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const [period,setPeriod]=useState<(typeof periods)[number][0]>('all');
  const open=(filters:EditorFilterValues,trigger:HTMLButtonElement)=>setEditor({trigger,filters});
  const metrics=[
    {label:'Líneas físicas',value:summary.physical,detail:'Registros CRI válidos',icon:'file',tone:'violet',filters:{criRecord:'valid'}},
    {label:'Mensajes finalizados',value:summary.complete,detail:'Secuencias observadas con F',icon:'trend',tone:'purple',filters:{criGroup:'complete'}},
    {label:'Reagrupados',value:summary.assembled,detail:'Secuencias P…F',icon:'file',tone:'violet',filters:{criGroup:'assembled'}},
    {label:'Incompletos',value:summary.incomplete,detail:'Secuencias sin F observado',icon:'warning',tone:'orange',filters:{criGroup:'incomplete'}},
  ] as const;
  const {stepMs,buckets:sourceBuckets}=summary.temporal[period];
  const buckets=sourceBuckets.filter(b=>b.stdout+b.stderr>0);
  // Join adjacent original UTC bins only for display; each group remains a precise range.
  const factor=Math.max(1,Math.ceil(buckets.length/64));
  const graph:Array<{start:number;end:number;stdout:number;stderr:number}>=[];
  for(let i=0;i<buckets.length;i+=factor){
    const chunk=buckets.slice(i,i+factor);
    graph.push({start:chunk[0].time,end:chunk.at(-1)!.time+stepMs,stdout:chunk.reduce((n,b)=>n+b.stdout,0),stderr:chunk.reduce((n,b)=>n+b.stderr,0)});
  }
  const peak=Math.max(1,...graph.map(b=>b.stdout+b.stderr));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{CRI_NAME}</h1>
      <p>Salida nativa de contenedores: P fragmento, F final. stderr no indica severidad.</p></div>
      <div className="ll-dash-file ll-cri-file"><strong>{file.name}</strong><span>CRI · {formatFileSize(file.size)}</span>
        {result.invalidLines>0 && <span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics" aria-label="Resumen Kubernetes CRI">{metrics.map(({filters,...metric})=>
      <div className="ll-cri-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-cri-action" disabled={!metric.value} aria-label={'Ver '+metric.label} onClick={e=>open(filters as EditorFilterValues,e.currentTarget)}/></div>)}</section>
    <div className="ll-cri-panels">
      <section className="ll-dash-panel ll-cri-wide" aria-label="Actividad UTC"><div className="ll-cri-heading"><h2>Actividad de mensajes finalizados</h2><div className="ll-cri-periods" aria-label="Intervalo temporal">{periods.map(([id,label])=><button type="button" key={id} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div></div><p className="ll-cri-sub">UTC del inicio del mensaje. Cada barra abre las primeras líneas físicas de sus mensajes. Los huecos sin actividad no se dibujan.</p>
        {graph.length?<><div className="ll-cri-chart">{graph.map(b=><button type="button" className="ll-cri-column" key={b.start} title={dt.format(b.start)+' – '+dt.format(b.end)+' UTC: '+b.stdout+' stdout / '+b.stderr+' stderr'} aria-label={dt.format(b.start)+' – '+dt.format(b.end)+' UTC: '+b.stdout+' stdout / '+b.stderr+' stderr'} onClick={e=>setEditor({trigger:e.currentTarget,filters:{criGroup:'complete',criWindow:b.start+':'+b.end},windowLabel:dt.format(b.start)+' – '+dt.format(b.end)+' UTC'})}><i className="ll-cri-out" style={{height:b.stdout/peak*100+'%'}}/><i className="ll-cri-err" style={{height:b.stderr/peak*100+'%'}}/></button>)}</div>
          <div className="ll-cri-axis"><time>{dt.format(graph[0].start)}</time><span>Intervalos de actividad · UTC</span><time>{dt.format(graph.at(-1)!.end)}</time></div><p className="ll-cri-legend"><i className="ll-cri-out"/>stdout <i className="ll-cri-err"/>stderr</p></>:<p className="ll-dash-empty">Sin mensajes finalizados.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Flujos"><h2>Flujos de salida</h2><p className="ll-cri-sub">Mensajes finalizados, por canal declarado.</p>
        <ul className="ll-cri-list">{streams.map(stream=><li key={stream}><button type="button" className="ll-cri-row" disabled={!summary[stream]} onClick={e=>open({stream,criGroup:'complete'},e.currentTarget)}><span><code>{stream}</code><span className="ll-cri-track"><i className={stream==='stdout'?'ll-cri-out':'ll-cri-err'} style={{width:summary[stream]/Math.max(1,summary.complete)*100+'%'}}/></span></span><strong>{nf.format(summary[stream])} ›</strong></button></li>)}</ul>
        <p className="ll-cri-sub">stderr es un canal, no una clasificación de error.</p>
      </section>
      <section className="ll-dash-panel" aria-label="Integridad de secuencias"><h2>Integridad de secuencias</h2><p className="ll-cri-sub">Reagrupadas son parte de finalizadas; las incompletas carecen de F observado.</p>
        <ul className="ll-cri-list">{streams.map(stream=><li key={stream} className="ll-cri-integrity"><code>{stream}</code>{(['complete','assembled','incomplete'] as const).map(state=><button type="button" key={state} disabled={!summary.integrity[stream][state]} onClick={e=>open({stream,criGroup:state},e.currentTarget)}><small>{state==='complete'?'Finalizadas':state==='assembled'?'Reagrupadas':'Incompletas'}</small><strong>{nf.format(summary.integrity[stream][state])}</strong></button>)}</li>)}</ul>
        <button type="button" className="ll-cri-row" disabled={!summary.partialLines} onClick={e=>open({tag:'P'},e.currentTarget)}><code>Fragmentos físicos P</code><strong>{nf.format(summary.partialLines)} ›</strong></button>
      </section>
      <section className="ll-dash-panel ll-cri-wide" aria-label="Últimos mensajes"><h2>Últimos mensajes observados</h2><p className="ll-cri-sub">Orden del archivo. Cada fila abre la primera línea; el intervalo puede intercalar otro flujo.</p>
        {summary.recent.length?<ol className="ll-cri-list">{summary.recent.map(record=><li key={record.line}><button type="button" className="ll-cri-row ll-cri-recent" onClick={e=>setEditor({trigger:e.currentTarget,line:record.line})}>
          <b className={record.complete?'ll-cri-complete':'ll-cri-incomplete'}>{record.complete?'F observado':'Sin F'}</b><span><code>{record.stream} · {record.message}{record.truncated?'…':''}</code><small>{record.timestamp} · {nf.format(record.fragments)} {record.fragments===1?'fragmento':'fragmentos'}</small></span><strong>Línea {nf.format(record.line)}{record.lastLine!==record.line?'–'+nf.format(record.lastLine):''} ›</strong>
        </button></li>)}</ol>:<p className="ll-dash-empty">Sin mensajes CRI.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={CRI_NAME} problem={null} totalRecords={summary.physical} initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{criWindow:editor.filters?.criWindow&&editor.windowLabel?[{value:editor.filters.criWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}