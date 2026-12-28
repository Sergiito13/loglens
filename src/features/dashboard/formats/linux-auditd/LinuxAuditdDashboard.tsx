import { useState } from 'react';
import { LINUX_AUDITD_NAME, type AuditOutcome } from '../../../../core/logs/parsers/linuxAuditd.parser';
import type { AuditRecordGroup, AuditSummary } from '../../../../core/logs/analysis/linuxAuditdSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { buildAuditActivityBuckets } from './auditActivityModel';
import './LinuxAuditdDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues; windowLabel?:string };
type Open=(target:Target)=>void;
const nf = new Intl.NumberFormat('es-ES');
const outcomeLabels: Record<AuditOutcome, string> = {
  success: 'Éxito registrado', failure: 'Fallo registrado', mixed: 'Resultados contradictorios', unknown: 'Sin resultado explícito',
};
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});

function AuditRanking({ title, description, groups, omitted, filter, open }: {
  title:string;description:string;groups:AuditRecordGroup[];omitted:number;filter:string;open:Open;
}) {
  const max=Math.max(1,...groups.map(g=>g.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <h2>{title}</h2><p className="ll-aud-sub">{description}</p>
    {groups.length ? <ol className="ll-aud-list">{groups.map(group =>
      <li key={group.name}><button className="ll-aud-row" type="button" onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:group.name},line:group.firstLine})}>
        <span><code>{group.name}</code><span className="ll-aud-track"><i style={{width:group.count/max*100+'%'}}/></span></span><strong>{nf.format(group.count)} &gt;</strong>
      </button></li>)}</ol> : <p className="ll-dash-empty">Sin datos registrados.</p>}
    {!!omitted&&<p className="ll-dash-note">{nf.format(omitted)} registros de grupos fuera del límite; incluidos en totales.</p>}
  </section>;
}
function AuditActivity({ temporal,open }: { temporal: DashboardProps['result']['temporal'];open:Open }) {
  const [period, setPeriod] = useState<'all' | 'lastHour' | 'lastSixHours' | 'lastDay'>('all');
  const series = temporal?.[period];
  const buckets = buildAuditActivityBuckets(series);
  const peak=Math.max(1,...buckets.map(bucket=>bucket.count));
  return <section className="ll-dash-panel ll-aud-wide" aria-label="Actividad Auditd">
    <div className="ll-aud-heading"><div><h2>Actividad de registros</h2><p className="ll-aud-sub">Líneas físicas válidas · UTC. Pulsa una barra para abrir el tramo exacto.</p></div>
      <div className="ll-aud-periods">{([['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h']] as const).map(([id,label])=>
        <button key={id} type="button" aria-pressed={id===period} onClick={()=>setPeriod(id)}>{label}</button>)}</div></div>
    {buckets.length ? <>
      <p className="ll-aud-sub">{nf.format((buckets[0].end-buckets[0].start)/1000)} s por tramo · UTC</p>
      <div className="ll-aud-chart">{buckets.map(bucket=>{const label=dt.format(bucket.start)+' UTC · '+nf.format(bucket.count)+' registros';return <button key={bucket.start} type="button" disabled={!bucket.count}
        aria-label={label} title={label} onClick={event=>open({trigger:event.currentTarget,filters:{auditWindow:bucket.start+':'+bucket.end},windowLabel:label})}>
        <i style={{height:bucket.count/peak*100+'%'}}/></button>;})}</div>
      <div className="ll-aud-axis"><time>{dt.format(buckets[0].start)} UTC</time><time>{dt.format(buckets.at(-1)!.end)} UTC</time></div>
      <details className="ll-aud-data"><summary>Ver datos del gráfico</summary><table><thead><tr><th>Tramo UTC</th><th>Registros</th></tr></thead>
        <tbody>{buckets.map(bucket=><tr key={bucket.start}><th scope="row">{dt.format(bucket.start)}</th><td>{nf.format(bucket.count)}</td></tr>)}</tbody></table></details>
    </>:<p className="ll-dash-empty">Sin registros en este intervalo.</p>}
  </section>;
}

export function LinuxAuditdDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:AuditSummary}){
  const [editor,setEditor]=useState<Target|null>(null);
  const d=summary.diagnostics;
  const metrics=[
    {label:'Registros válidos',value:summary.records,detail:'Líneas físicas interpretadas',icon:'file',tone:'violet',filters:{auditRecord:'valid'}},
    {label:'Eventos agrupados',value:summary.groupedEvents,detail:summary.ungroupedRecords?'Agrupación parcial':'Host, fecha y serial exactos',icon:'trend',tone:'purple',filters:{auditGrouped:'grouped'}},
    {label:'Éxito explícito',value:summary.outcomes.success,detail:'Eventos agrupados sin resultado contrario',icon:'file',tone:'violet',filters:{auditGrouped:'success'}},
    {label:'Fallo explícito',value:summary.outcomes.failure,detail:'Resultado observado, no severidad',icon:'warning',tone:'orange',filters:{auditGrouped:'failure'}},
  ] as const;
  const ranks=[
    {title:'Tipos de registro',description:'Tipos nativos; recuento de líneas físicas.',groups:summary.recordTypes,omitted:summary.omittedTypes,filter:'auditType'},
    {title:'Hosts registrados',description:'Solo node explícito; no se vinculan los registros sin host.',groups:summary.hosts,omitted:summary.omittedHosts,filter:'auditHost'},
    {title:'AUID observado',description:'Identificador original de auditoría de SYSCALL, sin resolver usuarios.',groups:d.auid.rows,omitted:d.auid.omitted,filter:'auditAuid'},
    {title:'UID observado',description:'UID explícito en SYSCALL; no equivale a identidad de una persona.',groups:d.uid.rows,omitted:d.uid.omitted,filter:'auditUid'},
    {title:'EXE literal',description:'Campo exe de SYSCALL, sin ejecutar ni decodificar.',groups:d.exe.rows,omitted:d.exe.omitted,filter:'auditExe'},
    {title:'COMM literal',description:'Nombre de proceso observado en SYSCALL.',groups:d.comm.rows,omitted:d.comm.omitted,filter:'auditComm'},
    {title:'PATH literal',description:'Campo name de registros PATH, sin resolver ni abrir rutas.',groups:d.pathName.rows,omitted:d.pathName.omitted,filter:'auditPath'},
    {title:'Arquitectura y syscall',description:'Par arch:syscall numérico, sin traducir ni deducir operación.',groups:d.syscallIdentity.rows,omitted:d.syscallIdentity.omitted,filter:'auditSyscall'},
  ];
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{LINUX_AUDITD_NAME}</h1>
      <p>Auditoría pasiva: registros físicos, eventos agrupados y resultados nativos. No se asigna severidad ni se deducen ataques.</p></div>
      <div className="ll-dash-file ll-aud-file"><strong>{file.name}</strong><span>Texto nativo · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen Auditd">{metrics.map(({filters,...metric})=>
      <div className="ll-aud-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-aud-action" disabled={!metric.value}
        aria-label={'Ver '+metric.label} onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
    {summary.ungroupedRecords>0&&<p className="ll-dash-note">{nf.format(summary.ungroupedRecords)} registros válidos sin agrupar por límite. Los resultados agrupados son parciales.</p>}
    <div className="ll-aud-panels">
      <AuditActivity temporal={result.temporal} open={setEditor}/>
      <section className="ll-dash-panel" aria-label="Resultados observados"><h2>Resultados observados</h2>
        <p className="ll-aud-sub">Eventos agrupados; abrir todos sus registros físicos, incluso los intercalados. No son recuentos de ataques.</p>
        <ul className="ll-aud-list">{Object.entries(summary.outcomes).map(([outcome,count])=><li key={outcome}>
          <button type="button" className="ll-aud-row" disabled={!count} onClick={event=>setEditor({trigger:event.currentTarget,filters:{auditGrouped:outcome}})}>
            <code>{outcomeLabels[outcome as AuditOutcome]}</code><strong>{nf.format(count)} &gt;</strong></button></li>)}</ul>
      </section>
      <section className="ll-dash-panel" aria-label="Resultados SYSCALL y AVC"><h2>SYSCALL frente a AVC</h2>
        <p className="ll-aud-sub">Registros físicos separados: success=yes/no de SYSCALL y decisión explícita denied/granted de AVC. Una denegación no equivale a un fallo SYSCALL.</p>
        <h3 className="ll-aud-minor">SYSCALL</h3><ul className="ll-aud-list">{Object.entries(d.syscall).map(([outcome,count])=><li key={outcome}>
          <button type="button" className="ll-aud-row" disabled={!count} onClick={event=>setEditor({trigger:event.currentTarget,filters:{auditSyscallOutcome:outcome}})}>
            <code>{outcomeLabels[outcome as AuditOutcome]}</code><strong>{nf.format(count)} &gt;</strong></button></li>)}</ul>
        <h3 className="ll-aud-minor">AVC</h3><ul className="ll-aud-list">{Object.entries(d.avc).map(([decision,count])=><li key={decision}>
          <button type="button" className="ll-aud-row" disabled={!count} onClick={event=>setEditor({trigger:event.currentTarget,filters:{auditAvc:decision}})}>
            <code>{decision==='denied'?'Denegado':decision==='granted'?'Permitido':'Sin decisión explícita'}</code><strong>{nf.format(count)} &gt;</strong></button></li>)}</ul>
      </section>
      {ranks.map(rank=><AuditRanking key={rank.filter} {...rank} open={setEditor}/>)}
      <section className="ll-dash-panel ll-aud-wide" aria-label="Últimos eventos agrupados"><h2>Últimos eventos agrupados</h2>
        <p className="ll-aud-sub">Fecha UTC; las líneas pueden estar intercaladas. Abre todos los registros del evento original, no un rango que incluya eventos ajenos.</p>
        {summary.latestEvents.length?<ol className="ll-aud-list">{summary.latestEvents.map(row=><li key={row.key}>
          <button type="button" className="ll-aud-row ll-aud-event" onClick={event=>setEditor({trigger:event.currentTarget,filters:{auditEvent:row.key},line:row.firstLine})}>
            <b className="ll-aud-badge">{outcomeLabels[row.outcome]}</b><span><code>{row.auditId} · {row.host??'Sin host'}</code><small>{row.timestamp} · {nf.format(row.records)} registros</small></span><strong>Línea {nf.format(row.firstLine)} &gt;</strong>
          </button></li>)}</ol>:<p className="ll-dash-empty">No hay eventos agrupados.</p>}
      </section>
      <section className="ll-dash-panel ll-aud-wide" aria-label="Contexto incompleto"><h2>Contexto incompleto</h2><p className="ll-aud-sub">No se imputa un host ausente y no se reconstruyen registros perdidos.</p>
        <button type="button" className="ll-aud-row" disabled={!summary.recordsWithoutHost} onClick={event=>setEditor({trigger:event.currentTarget,filters:{auditRecord:'no-host'}})}>
          <code>Registros sin host explícito</code><strong>{nf.format(summary.recordsWithoutHost)} &gt;</strong></button>
        <button type="button" className="ll-aud-row" disabled={!result.issues[0]} onClick={event=>setEditor({trigger:event.currentTarget,line:result.issues[0]?.lineNumber})}>
          <code>Líneas no reconocidas (abrir primera disponible)</code><strong>{nf.format(result.invalidLines)} &gt;</strong></button>
      </section>
    </div>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={result.format} format={LINUX_AUDITD_NAME} problem={null} totalRecords={summary.records}
    initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{auditWindow:editor.filters?.auditWindow&&editor.windowLabel?[{value:editor.filters.auditWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
