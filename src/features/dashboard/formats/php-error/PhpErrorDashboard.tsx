import { useState } from 'react';
import { isPhpError, PHP_ERROR_LEVELS, PHP_ERROR_NAME } from '../../../../core/logs/parsers/phpError.parser';
import type { PhpErrorGroup, PhpErrorSummary } from '../../../../core/logs/analysis/phpErrorSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createPhpErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './PhpErrorDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues; range?: TableTimeRange };
type Open = (target:Target)=>void;
const nf = new Intl.NumberFormat('es-ES');

function Ranking({title,description,groups,filter,omitted=0,open}:{
  title:string;description:string;groups:PhpErrorGroup[];filter:'phpLevel'|'phpFile'|'phpException';omitted?:number;open:Open;
}) {
  const max=Math.max(1,...groups.map(g=>g.count));
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-php-sub">{description}</p>
    {groups.length?<ul className="ll-php-list">{groups.map(row=><li className="ll-php-group" key={row.name}>
      <button type="button" className="ll-php-row" onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:row.name},line:row.firstLine})}>
        <span><code>{row.name}</code><span className="ll-php-track"><i className="ll-php-error" style={{width:row.errors/max*100+'%'}}/>
          <i className="ll-php-other" style={{width:(row.count-row.errors)/max*100+'%'}}/></span></span><strong>{nf.format(row.count)} &gt;</strong>
      </button>
      {filter!=='phpLevel'&&<button type="button" className="ll-php-pill" disabled={!row.errors} aria-label={'Ver errores de '+row.name}
        onClick={event=>open({trigger:event.currentTarget,filters:{[filter]:row.name,phpRecord:'errors'}})}>{nf.format(row.errors)}</button>}
    </li>)}</ul>:<p className="ll-dash-empty">Sin datos identificables.</p>}
    {!!omitted&&<p className="ll-dash-note">{nf.format(omitted)} eventos de grupos fuera del límite; incluidos en totales.</p>}
    <p className="ll-php-legend"><i className="ll-php-error"/>Errores <i className="ll-php-other"/>Otros diagnósticos</p>
  </section>;
}
export function PhpErrorDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: PhpErrorSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const d=summary.diagnostics;
  const metrics=[
    {label:'Eventos',value:summary.events,detail:'Diagnósticos válidos, no líneas',icon:'file',tone:'violet',filters:{phpRecord:'valid'}},
    {label:'Errores',value:summary.errors,detail:'Fatales, recuperables, capturables y de sintaxis',icon:'error',tone:'pink',filters:{phpRecord:'errors'}},
    {label:'Avisos',value:summary.warnings,detail:'Warning explícito',icon:'warning',tone:'orange',filters:{phpLevel:'Warning'}},
    {label:'Deprecated',value:summary.deprecated,detail:'Diagnósticos de obsolescencia',icon:'trend',tone:'purple',filters:{phpLevel:'Deprecated'}},
  ] as const;
  const levels=[...summary.levels].sort((a,b)=>PHP_ERROR_LEVELS.indexOf(a.name as typeof PHP_ERROR_LEVELS[number])-PHP_ERROR_LEVELS.indexOf(b.name as typeof PHP_ERROR_LEVELS[number]));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{PHP_ERROR_NAME}</h1>
        <p>Diagnósticos nativos de PHP: gravedad, archivos, puntos del código, mensajes repetidos y trazas.</p></div>
      <div className="ll-dash-file ll-php-file"><strong>{file.name}</strong><span>PHP Error Log · {formatFileSize(file.size)}</span>
        <span>{nf.format(result.invalidLines)} {result.invalidLines===1?'línea':'líneas'} sin interpretar</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de PHP Error Log">{metrics.map(({filters,...metric})=>
      <div className="ll-php-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-php-action" disabled={!metric.value}
        aria-label={'Ver '+metric.label} onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
    <div className="ll-php-panels">
      <div className="ll-php-wide"><NginxErrorTimeline kind="php-error" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createPhpErrorPeakRange(peak.start, peak.end), trigger })} /></div>
      <Ranking title="Niveles del registro" description="Severidad original; no inferida a partir del mensaje." groups={levels} filter="phpLevel" open={setEditor}/>
      <Ranking title="Archivos de origen" description="Ubicaciones explícitas; hasta 12 grupos ordenados por errores. El contador rosa abre solo errores." groups={summary.files} filter="phpFile" omitted={summary.omittedFiles} open={setEditor}/>
      <section className="ll-dash-panel" aria-label="Puntos de código"><h2>Puntos de código</h2><p className="ll-php-sub">Archivo y número de línea del código fuente, no número de línea del log. Agrupación exacta.</p>
        {d.locations.rows.length?<ol className="ll-php-list">{d.locations.rows.map(row=><li className="ll-php-group" key={row.key}>
          <button type="button" className="ll-php-row" onClick={event=>setEditor({trigger:event.currentTarget,line:row.firstLine,filters:{phpLocation:row.key}})}>
            <span><code>{row.file}</code><small>Línea de código {nf.format(row.sourceLine)} · {nf.format(row.warnings)} avisos</small></span><strong>{nf.format(row.count)} &gt;</strong>
          </button><button type="button" className="ll-php-pill" disabled={!row.errors} aria-label={'Ver errores de '+row.file+':'+row.sourceLine}
            onClick={event=>setEditor({trigger:event.currentTarget,filters:{phpLocation:row.key,phpRecord:'errors'}})}>{nf.format(row.errors)}</button>
        </li>)}</ol>:<p className="ll-dash-empty">Sin ubicaciones explícitas.</p>}
        {!!d.locations.omitted&&<p className="ll-dash-note">{nf.format(d.locations.omitted)} eventos fuera del ranking limitado.</p>}
      </section>
      <Ranking title="Clases de excepción" description="Clases identificadas en diagnósticos Uncaught, no causas inferidas." groups={summary.exceptions} filter="phpException" omitted={summary.omittedExceptions} open={setEditor}/>
      <section className="ll-dash-panel ll-php-wide" aria-label="Diagnósticos repetidos"><h2>Diagnósticos repetidos</h2><p className="ll-php-sub">Mismo nivel y mensaje exacto, incluidos errores, avisos y Deprecated. No se agrupan mensajes parecidos.</p>
        {d.incidents.rows.length?<ol className="ll-php-list">{d.incidents.rows.map(row=><li key={row.key}>
          <button type="button" className="ll-php-row ll-php-event" onClick={event=>setEditor({trigger:event.currentTarget,line:row.firstLine,filters:{phpIncident:row.key}})}>
            <b className={isPhpError(row.level)?'ll-php-error-badge':'ll-php-warn-badge'}>{row.level}</b>
            <span><code>{row.message}</code></span><strong>{nf.format(row.count)} &gt;</strong>
          </button>
        </li>)}</ol>:<p className="ll-dash-empty">Sin diagnósticos de estos niveles.</p>}
        {!!d.incidents.omitted&&<p className="ll-dash-note">{nf.format(d.incidents.omitted)} diagnósticos fuera del ranking por tamaño o cardinalidad.</p>}
      </section>
      <section className="ll-dash-panel ll-php-wide" aria-label="Últimos errores"><h2>Últimos errores</h2><p className="ll-php-sub">Orden físico del archivo; abre el encabezado del error. El rango incluye su traza reconocida.</p>
        {summary.latestErrors.length ? <ol className="ll-php-list">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-php-row ll-php-event" onClick={event => setEditor({ line: error.line, trigger: event.currentTarget })}>
            <b className="ll-php-error-badge">{error.level}</b><span><code>{error.message}</code>
              <small>{error.timestamp??'Fecha no disponible'}{error.exception?' · '+error.exception:''}</small>
              {error.sourceFile&&<small>Origen: {error.sourceFile}{error.sourceLine!==null?':'+error.sourceLine:''}</small>}</span>
            <strong>Línea {nf.format(error.line)}{error.endLine>error.line?'–'+nf.format(error.endLine):''} &gt;</strong>
          </button></li>)}</ol> : <p className="ll-dash-empty">No hay errores registrados.</p>}
      </section>
      <section className="ll-dash-panel ll-php-wide" aria-label="Trazas y fechas"><h2>Trazas, fechas y contexto</h2><p className="ll-php-sub">Las trazas se cuentan una vez y la gráfica UTC excluye las zonas no resueltas.</p>
        {([{label:'Eventos con traza',count:summary.eventsWithTrace,key:'trace'},{label:'Eventos sin zona resuelta',count:summary.unresolvedTimezones,key:'undated'},
          {label:'Sin ubicación de origen explícita',count:d.missingLocation,key:'missing-location'}]).map(row=><button type="button" className="ll-php-row" key={row.key} disabled={!row.count}
            onClick={event=>setEditor({trigger:event.currentTarget,filters:{phpRecord:row.key}})}><code>{row.label}</code><strong>{nf.format(row.count)} &gt;</strong></button>)}
        {summary.truncatedTraceEvents > 0 && <p className="ll-dash-muted">{nf.format(summary.truncatedTraceEvents)} trazas con vista previa limitada; consulta el archivo original.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={PHP_ERROR_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    filterChoices={{phpLocation:d.locations.rows.map(row=>({value:row.key,label:row.file+':'+row.sourceLine})),
      phpIncident:d.incidents.rows.map(row=>({value:row.key,label:row.level+' · '+row.message.slice(0,100)}))}}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
