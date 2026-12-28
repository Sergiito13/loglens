import { useMemo, useState } from 'react';
import { CLOUDTRAIL_FORMAT, CLOUDTRAIL_NAME } from '../../../../core/logs/parsers/cloudTrailSyntax';
import type { CloudTrailSummary } from '../../../../core/logs/analysis/cloudTrailSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { CloudTrailTable } from './CloudTrailTable';
import { cloudTrailActivity } from './cloudTrailActivity';
import './CloudTrailDashboard.css';

type Props = DashboardProps & { summary: CloudTrailSummary };
type Target={trigger:HTMLButtonElement;line?:number;filters?:EditorFilterValues;windowLabel?:string};
type Open=(target:Target)=>void;
const number=new Intl.NumberFormat('es-ES');
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});

function Ranking({ title, description, groups, omitted, filter, open }: {title:string;description:string;groups:CloudTrailSummary['services'];omitted:number;filter:string;open:Open}) {
  const max=Math.max(1,...groups.map(g=>g.events));
  return <section className="ll-dash-panel" aria-label={title}>
    <h2>{title}</h2><p className="ll-ct-sub">{description}</p>
    {groups.length?<ol className="ll-ct-list">{groups.map(group=><li key={group.name}>
      <button className="ll-ct-row" type="button" onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:group.name}})}>
        <span><code>{group.name}</code><span className="ll-ct-track"><i style={{width:group.events/max*100+'%'}}/></span><small>{number.format(group.explicitErrors)} con código de error</small></span><strong>{number.format(group.events)} &gt;</strong>
      </button></li>)}</ol>:<p className="ll-dash-empty">Sin datos registrados.</p>}
    {!!omitted&&<p className="ll-dash-note">Ranking parcial: {number.format(omitted)} registros en grupos no retenidos.</p>}
  </section>;
}
function Distribution({title,description,groups,labels,filter,open}:{title:string;description:string;groups:Record<string,number>;labels:Record<string,string>;filter:string;open:Open}){
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-ct-sub">{description}</p>
    <ul className="ll-ct-list">{Object.entries(groups).map(([key,count])=><li key={key}><button className="ll-ct-row" type="button" disabled={!count} onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:key}})}><code>{labels[key]}</code><strong>{number.format(count)} &gt;</strong></button></li>)}</ul>
  </section>;
}
function Activity({rows,open}:{rows:CloudTrailSummary['rows'];open:Open}){
  const [hours,setHours]=useState<number|undefined>();
  const buckets=useMemo(()=>cloudTrailActivity(rows,hours),[rows,hours]);
  const peak=Math.max(1,...buckets.map(b=>b.events));
  return <section className="ll-dash-panel ll-ct-wide" aria-label="Actividad CloudTrail">
    <div className="ll-ct-heading"><div><h2>Actividad de registros</h2><p className="ll-ct-sub">UTC · Registros válidos y códigos de error explícitos. Abre el intervalo original.</p></div>
      <div className="ll-ct-periods">{([['Todo',undefined],['1 h',1],['6 h',6],['24 h',24]] as const).map(([label,value])=><button type="button" key={label} aria-pressed={hours===value} onClick={()=>setHours(value)}>{label}</button>)}</div></div>
    {buckets.length?<><p className="ll-ct-sub">Violeta: registros · Rosa: con errorCode · {number.format((buckets[0].end-buckets[0].start)/60000)} min por tramo</p>
      <div className="ll-ct-chart">{buckets.map(bucket=>{const label=dt.format(bucket.start)+' UTC · '+bucket.events+' registros';return <button key={bucket.start} type="button" title={label} aria-label={label} disabled={!bucket.events} onClick={event=>open({trigger:event.currentTarget,filters:{ctWindow:bucket.start+':'+bucket.end},windowLabel:label})}>
        <i style={{height:bucket.events/peak*100+'%'}}><b style={{height:bucket.errors/Math.max(1,bucket.events)*100+'%'}}/></i></button>;})}</div>
      <div className="ll-ct-axis"><time>{dt.format(buckets[0].start)} UTC</time><time>{dt.format(buckets.at(-1)!.end)} UTC</time></div>
      <details className="ll-ct-data"><summary>Ver datos del gráfico</summary><table><thead><tr><th>Tramo UTC</th><th>Registros</th><th>Con errorCode</th></tr></thead><tbody>{buckets.map(b=><tr key={b.start}><th scope="row">{dt.format(b.start)}</th><td>{b.events}</td><td>{b.errors}</td></tr>)}</tbody></table></details></>:<p className="ll-dash-empty">Sin registros.</p>}
  </section>;
}
export function CloudTrailDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor,setEditor]=useState<Target|null>(null);
  const d=summary.diagnostics;
  const metrics=[
    {label:'Registros válidos',value:summary.events,detail:'Elementos válidos de Records',icon:'file',tone:'violet',filter:'valid'},
    {label:'Errores explícitos',value:summary.explicitErrors,detail:'Con errorCode registrado',icon:'error',tone:'pink',filter:'error'},
    {label:'Denegaciones explícitas',value:d.outcomes.denied,detail:'Códigos de acceso conocidos',icon:'warning',tone:'orange',filter:'denied'},
    {label:'Sin código de error',value:summary.withoutErrorCode,detail:'No implica éxito de la operación',icon:'critical',tone:'purple',filter:'without-error'},
  ] as const;
  const ranks=[
    {title:'Servicios',description:'eventSource literal; top por registros.',groups:summary.services,omitted:summary.omitted.services,filter:'ctService'},
    {title:'Operaciones',description:'Par eventSource / eventName registrado.',groups:summary.actions,omitted:summary.omitted.actions,filter:'ctAction'},
    {title:'Tipos de identidad',description:'userIdentity.type; no identifica a una persona.',groups:summary.identityTypes,omitted:summary.omitted.identityTypes,filter:'ctIdentity'},
    {title:'Regiones',description:'awsRegion literal; no ubicación de un usuario.',groups:d.regions.rows,omitted:d.regions.omitted,filter:'ctRegion'},
    {title:'Códigos de error',description:'errorCode exacto; sin deducir causa o ataque.',groups:d.codes.rows,omitted:d.codes.omitted,filter:'ctCode'},
    {title:'Tipos de evento',description:'eventType explícito, p. ej. AwsApiCall.',groups:d.eventTypes.rows,omitted:d.eventTypes.omitted,filter:'ctEventType'},
    {title:'Categorías de evento',description:'eventCategory explícita, no inferida.',groups:d.categories.rows,omitted:d.categories.omitted,filter:'ctCategory'},
  ];
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button className="ll-dash-new" type="button" onClick={event=>setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>}/>
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{CLOUDTRAIL_NAME}</h1>
      <p>Auditoría pasiva local · Operaciones, identidad registrada, regiones y resultados explícitos. No se conecta a AWS. Los filtros del editor seleccionan líneas físicas del documento, no registros reconstruidos.</p></div>
      <div className="ll-dash-file ll-ct-file"><strong>{file.name}</strong><span>JSON Records · {formatFileSize(file.size)}</span><span>{number.format(summary.invalidItems)} {summary.invalidItems===1?'elemento omitido':'elementos omitidos'}</span></div></section>
    <section className="ll-dash-metrics" aria-label="Resumen de CloudTrail">{metrics.map(({filter,...metric})=>
      <div className="ll-ct-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-ct-action" aria-label={'Ver '+metric.label} disabled={!metric.value} onClick={event=>setEditor({trigger:event.currentTarget,filters:{ctOutcome:filter}})}/></div>)}</section>
    <div className="ll-ct-panels">
      <Activity rows={summary.rows} open={setEditor}/>
      <section className="ll-dash-panel" aria-label="Integridad del documento"><h2>Integridad del documento</h2><p className="ll-ct-sub">IDs literales distintos, sin mostrar sus valores. No se deduplican registros ni se supone que cada repetición sea un incidente.</p>
        <dl className="ll-ct-integrity"><div><dt>IDs distintos</dt><dd>{number.format(d.uniqueIds)}</dd></div><div><dt>IDs distintos repetidos</dt><dd>{number.format(d.repeatedIds)}</dd></div></dl>
        <button type="button" className="ll-ct-row" disabled={!d.duplicateRecords} onClick={event=>setEditor({trigger:event.currentTarget,filters:{ctDuplicate:'repeated'}})}><code>Registros con ID repetido</code><strong>{number.format(d.duplicateRecords)} &gt;</strong></button>
        <button type="button" className="ll-ct-row" disabled={!result.issues[0]} onClick={event=>setEditor({trigger:event.currentTarget,line:result.issues[0]?.lineNumber})}><code>Elementos omitidos (primero disponible)</code><strong>{number.format(summary.invalidItems)} &gt;</strong></button></section>
      <Distribution title="Resultados observados" description="Solo códigos literales; una denegación no demuestra intención maliciosa ni su causa." groups={d.outcomes} labels={{denied:'Denegación explícita','other-error':'Otro error','without-error':'Sin código de error'}} filter="ctOutcome" open={setEditor}/>
      <Distribution title="Modo de acceso" description="readOnly booleano explícito, sin inferir por el nombre de la operación." groups={d.readOnly} labels={{true:'Solo lectura (true)',false:'No solo lectura (false)',unknown:'No consta'}} filter="ctReadOnly" open={setEditor}/>
      <Distribution title="Eventos de gestión" description="managementEvent booleano explícito. No sustituye eventCategory." groups={d.management} labels={{true:'Gestión (true)',false:'No gestión (false)',unknown:'No consta'}} filter="ctManagement" open={setEditor}/>
      <Distribution title="Contexto de identidad" description="Solo presencia de campos ARN/principalId. Sin valores de identidad, cuenta ni IP." groups={d.identity} labels={{both:'ARN y principalId',arn:'Solo ARN',principal:'Solo principalId',neither:'Sin esos campos'}} filter="ctEvidence" open={setEditor}/>
      {ranks.map(rank=><Ranking key={rank.filter} {...rank} open={setEditor}/>)}
    </div>
    <CloudTrailTable rows={summary.rows} onOpen={(event,row)=>setEditor({trigger:event.currentTarget,line:row.line,filters:{ctRecord:String(row.record)}})}/>
  </DashboardLayout>
  {editor&&<LogExplorer file={file} formatId={CLOUDTRAIL_FORMAT} format={CLOUDTRAIL_NAME} problem={null} totalRecords={summary.events} initialLine={editor.line}
    initialFilters={editor.filters} filterChoices={{ctWindow:editor.filters?.ctWindow&&editor.windowLabel?[{value:editor.filters.ctWindow,label:editor.windowLabel}]:[]}} onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
