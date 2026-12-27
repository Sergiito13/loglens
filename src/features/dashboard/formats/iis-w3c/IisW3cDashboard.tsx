import { useMemo, useState } from 'react';
import { iisCodeKey, iisCodeLabel } from '../../../../core/editor/adapters/iisW3c.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import './IisW3cDashboard.css';
import type { IisW3cSummary } from '../../../../core/logs/analysis/iisW3cSummary';
import { IIS_W3C_NAME } from '../../../../core/logs/parsers/iisW3cSyntax';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { httpNumber as nf } from '../http-access/httpAccessPresentation';
import { IisW3cCodes } from './IisW3cPanels';

type Target={line?:number;filters?:EditorFilterValues;trigger:HTMLButtonElement;windowLabel?:string};
const dt=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'});
export function IisW3cDashboard({file,result,summary,onNewFile}:DashboardProps&{summary:IisW3cSummary}){
 const [editor,setEditor]=useState<Target|null>(null);
 const filterChoices=useMemo(()=>({
   iisCode:summary.errorCodes.map(({status,substatus})=>({value:iisCodeKey(status,substatus),label:substatus===null?status+' · sin subestado':iisCodeLabel(status,substatus)})),
   iisWin32:summary.win32Codes.map(({code})=>({value:String(code),label:String(code)})),
   iisRoute:summary.slowRoutes.map(({method,path})=>({value:JSON.stringify([method,path]),label:method+' '+path})),
 }),[summary.errorCodes,summary.win32Codes,summary.slowRoutes]);
 const metrics=[
   {label:'Peticiones',value:summary.requests,detail:'Registros válidos',icon:'file',tone:'violet',enabled:summary.requests>0,filters:{iisRecord:'valid'}},
   {label:'HTTP 4xx',value:summary.missingStatus===summary.requests?'Sin datos':summary.statusFamilies['4xx'],detail:'Respuestas de cliente',icon:'warning',tone:'orange',enabled:summary.statusFamilies['4xx']>0,filters:{status:'4xx'}},
   {label:'HTTP 5xx',value:summary.missingStatus===summary.requests?'Sin datos':summary.statusFamilies['5xx'],detail:'Errores de servidor',icon:'error',tone:'pink',enabled:summary.statusFamilies['5xx']>0,filters:{status:'5xx'}},
   {label:'Latencia p95',value:summary.p95Ms===null?'Sin datos':nf.format(summary.p95Ms)+' ms',detail:summary.latencySamples?'Estimación · '+nf.format(summary.latencySamples)+' muestras':'Sin duraciones válidas',icon:'trend',tone:'purple',enabled:summary.latencySamples>0,filters:{iisRecord:'timed'}},
 ] as const;
 const peak=Math.max(1,...(summary.trend?.buckets.map(b=>b.errors+b.warnings)??[]));
 const slowMax=Math.max(1,...summary.slowRoutes.map(r=>r.p95Ms));
 const winMax=Math.max(1,...summary.win32Codes.map(r=>r.count));
 return <><DashboardLayout>
   <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={e=>setEditor({trigger:e.currentTarget})}>Abrir en el editor</button>}/>
   <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{IIS_W3C_NAME}</h1>
   <p>Tráfico, subestados HTTP, códigos Win32 y latencia registrada por Microsoft IIS.</p></div><div className="ll-dash-file ll-iwp-file"><strong>{file.name}</strong><span>W3C · {formatFileSize(file.size)}</span>{result.invalidLines>0&&<span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span>}</div></section>
   <section className="ll-dash-metrics" aria-label="Resumen de IIS">{metrics.map(({enabled,filters,...metric})=>
     <div key={metric.label} className="ll-iwp-metric"><MetricCard {...metric}/><button type="button" className="ll-iwp-action" disabled={!enabled} aria-label={'Ver '+metric.label+' en el editor'} onClick={e=>setEditor({trigger:e.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
   {summary.missingStatus>0&&<p className="ll-dash-muted">Peticiones sin estado HTTP registrado: {nf.format(summary.missingStatus)}.</p>}
   <div className="ll-iwp-panels">
     <section className="ll-dash-panel ll-iwp-wide" aria-label="Respuestas HTTP en el tiempo"><div className="ll-iwp-heading"><div><h2>Respuestas HTTP en el tiempo</h2><p>Incidencias 4xx y 5xx; selecciona un intervalo UTC.</p></div><span>UTC</span></div>
       {summary.trend?<><div className="ll-iwp-chart">{summary.trend.buckets.map(b=>
         <button type="button" key={b.time} className="ll-iwp-column" disabled={!b.errors&&!b.warnings} title={dt.format(b.time)+': '+b.errors+' 5xx / '+b.warnings+' 4xx'} aria-label={dt.format(b.time)+': '+b.errors+' 5xx / '+b.warnings+' 4xx'}
           onClick={e=>setEditor({trigger:e.currentTarget,filters:{iisWindow:b.time+':'+(b.time+summary.trend!.stepMs)},windowLabel:dt.format(b.time)+' UTC'})}><i className="ll-iwp-error" style={{height:b.errors/peak*100+'%'}}/><i className="ll-iwp-warning" style={{height:b.warnings/peak*100+'%'}}/></button>)}</div>
         <div className="ll-iwp-axis"><time>{dt.format(summary.trend.buckets[0].time)}</time><span>{nf.format(summary.trend.stepMs/1000)} s / tramo</span><time>{dt.format(summary.trend.buckets.at(-1)!.time)}</time></div><p className="ll-iwp-legend"><span><i className="ll-iwp-error"/>5xx</span><span><i className="ll-iwp-warning"/>4xx</span></p></>:<p className="ll-dash-empty">No hay incidencias HTTP con fecha.</p>}
     </section>
     <IisW3cCodes summary={summary} open={(code,trigger)=>setEditor({trigger,filters:{iisCode:code}})}/>
     <section className="ll-dash-panel" aria-label="Estados Win32"><div className="ll-iwp-heading"><div><h2>Estados Win32</h2><p>Códigos nativos no cero; no equivalen automáticamente a un fallo HTTP.</p></div><span>WIN32</span></div>
       {summary.win32Codes.length?<ol className="ll-iwp-list">{summary.win32Codes.map(g=><li key={g.code}><button type="button" className="ll-iwp-row" onClick={e=>setEditor({trigger:e.currentTarget,filters:{iisWin32:String(g.code)}})}>
         <span className="ll-iwp-body"><code>{g.code}</code><span className="ll-iwp-track"><i className="ll-iwp-other" style={{width:g.count/winMax*100+'%'}}/></span></span><strong>{nf.format(g.count)} ›</strong></button></li>)}</ol>:<p className="ll-dash-empty">No hay estados Win32 distintos de cero.</p>}
       {summary.missingWin32>0&&<p className="ll-dash-note">{nf.format(summary.missingWin32)} peticiones sin estado Win32.</p>}
       {summary.omittedWin32>0&&<p className="ll-dash-note">{nf.format(summary.omittedWin32)} códigos fuera del límite.</p>}
     </section>
     <section className="ll-dash-panel ll-iwp-wide" aria-label="Rutas lentas de IIS"><div className="ll-iwp-heading"><div><h2>Rutas lentas</h2><p>p95 estimado según time-taken, por método y ruta. Abre todas sus muestras de duración o la petición más lenta.</p></div><span>LATENCIA</span></div>
       {summary.slowRoutes.length?<ol className="ll-iwp-list">{summary.slowRoutes.map(g=><li className="ll-iwp-group" key={JSON.stringify([g.method,g.path])}><button type="button" className="ll-iwp-row" onClick={e=>setEditor({trigger:e.currentTarget,filters:{iisRoute:JSON.stringify([g.method,g.path])}})}>
         <span className="ll-iwp-body"><code>{g.method} {g.path}</code><span className="ll-iwp-track"><i className="ll-iwp-other" style={{width:g.p95Ms/slowMax*100+'%'}}/></span><small>{nf.format(g.samples)} muestras</small></span><strong>{nf.format(g.p95Ms)} ms</strong></button><button type="button" className="ll-iwp-count" onClick={e=>setEditor({trigger:e.currentTarget,line:g.line})}>Línea {nf.format(g.line)} ›</button></li>)}</ol>:<p className="ll-dash-empty">No hay rutas con duración registrada.</p>}
       {summary.omittedRoutes>0&&<p className="ll-dash-note">{nf.format(summary.omittedRoutes)} muestras fuera del ranking; incluidas en el p95 global.</p>}
     </section>
     <section className="ll-dash-panel ll-iwp-wide" aria-label="Familias HTTP"><div className="ll-iwp-heading"><div><h2>Distribución HTTP</h2><p>Respuestas por familia. No se presupone éxito si el estado falta.</p></div><span>HTTP</span></div>
       <div className="ll-iwp-status">{(['1xx','2xx','3xx','4xx','5xx'] as const).map(f=><button type="button" key={f} disabled={!summary.statusFamilies[f]} onClick={e=>setEditor({trigger:e.currentTarget,filters:{status:f}})}><small>{f}</small><strong>{nf.format(summary.statusFamilies[f])}</strong></button>)}</div>
     </section>
   </div>
 </DashboardLayout>
 {editor&&<LogExplorer file={file} formatId={result.format} format={IIS_W3C_NAME} problem={null} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.requests}
   filterChoices={{...filterChoices,iisWindow:editor.filters?.iisWindow&&editor.windowLabel?[{value:editor.filters.iisWindow,label:editor.windowLabel}]:[]}}
   onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
 </>;
}