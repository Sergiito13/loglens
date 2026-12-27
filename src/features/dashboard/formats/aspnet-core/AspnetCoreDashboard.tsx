import { ASPNET_CORE_ERROR_FILTER } from '../../../../core/editor/adapters/aspnetCoreJson.adapter';
import { useState } from 'react';
import { ASPNET_CORE_JSON_FORMAT, ASPNET_CORE_JSON_NAME } from '../../../../core/logs/parsers/aspnetCoreJson.parser';
import type { AspnetCoreDashboardSummary, AspnetRank } from '../../../../core/logs/analysis/aspnetCoreDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './AspnetCoreDashboard.css';

type Target = { trigger: HTMLButtonElement; filters?: EditorFilterValues; line?: number; windowLabel?: string };
type Open = (target: Target) => void;
const format = new Intl.NumberFormat('es-ES');
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });

function TrendChart({ trend, open }: { trend: NonNullable<AspnetCoreDashboardSummary['trend']>; open: Open }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0], last = trend.buckets.at(-1)!;
  return <>
    <div className="ll-aspnet-legend">
      <span>{format.format(trend.stepMs / 1000)} s por barra · UTC</span>
      <span><i className="ll-aspnet-error" /> Errores</span>
      <span><i className="ll-aspnet-warning" /> Avisos</span>
    </div>
    <div className="ll-aspnet-chart">
      {trend.buckets.map(({ time, errors, warnings }) => {
        const label = date.format(time) + ': ' + format.format(errors) + ' errores / ' + format.format(warnings) + ' avisos';
        return <button type="button" key={time} className="ll-aspnet-column" title={label} aria-label={label} disabled={!errors && !warnings}
          onClick={event => open({ trigger: event.currentTarget, filters: { aspnetRecord:'incident', aspnetWindow:time + ':' + (time + trend.stepMs) }, windowLabel: label })}>
          <span className="ll-aspnet-error" style={{ height: 100 * errors / peak + '%' }} />
          <span className="ll-aspnet-warning" style={{ height: 100 * warnings / peak + '%' }} />
        </button>;
      })}
    </div>
    <div className="ll-aspnet-axis"><time>{date.format(first.time)}</time>{last.time !== first.time && <time>{date.format(last.time)}</time>}</div>
    <details className="ll-aspnet-details"><summary>Ver datos del gráfico</summary>
      <table><thead><tr><th scope="col">Inicio del tramo (UTC)</th><th scope="col">Errores</th><th scope="col">Avisos</th></tr></thead>
        <tbody>{trend.buckets.map(({ time, errors, warnings }) => <tr key={time}>
          <th scope="row">{date.format(time)}</th><td>{format.format(errors)}</td><td>{format.format(warnings)}</td>
        </tr>)}</tbody></table>
    </details>
  </>;
}

function Ranking({ id, title, filter, ranking, onOpen }: {
  id: string; title: string; filter: 'eventId' | 'category';
  ranking: AspnetRank; onOpen: Open;
}) {
  const max = Math.max(1, ...ranking.groups.map(row => row.count));
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-dash-panel-heading"><div><h2 id={id}>{title}</h2><p>Hasta 10 grupos con más errores.</p></div></div>
    {ranking.groups.length ? <ol className="ll-aspnet-list">
      {ranking.groups.map(({ name, count }) => <li key={name}><button type="button"
        aria-label={'Ver errores de ' + name + ' (' + format.format(count) + ')'}
        onClick={event => onOpen({ trigger: event.currentTarget, filters: { level: ASPNET_CORE_ERROR_FILTER, [filter]: name } })}>
        <span><code>{name}</code><span className="ll-asp-track"><i className="ll-aspnet-error" style={{width:count/max*100+'%'}} /></span></span><strong>{format.format(count)}</strong><span aria-hidden="true">&gt;</span>
      </button></li>)}
    </ol> : <p className="ll-dash-empty">No hay errores para mostrar.</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">
      Desglose parcial: {format.format(ranking.omittedEvents)} errores superaron el límite de grupos. Los totales no cambian.
    </p>}
  </section>;
}

function DiagnosticRows({ title, description, ranking, filter, open }: {
  title: string; description: string; ranking: AspnetCoreDashboardSummary['diagnostics']['requests']; filter: 'requestId' | 'exceptionType'; open: Open;
}) {
  const max = Math.max(1,...ranking.rows.map(row => row.count));
  return <section className="ll-dash-panel" aria-label={title}><h2>{title}</h2><p className="ll-asp-sub">{description}</p>
    {ranking.rows.length ? <ol className="ll-asp-row-list">{ranking.rows.map(row => <li key={row.name}>
      <button type="button" className="ll-asp-row" onClick={event => open({trigger:event.currentTarget, line:row.firstLine, filters:{ [filter]:row.name }})}>
        <span><code>{row.name}</code><span className="ll-asp-track"><i className="ll-aspnet-error" style={{width:row.errors/max*100+'%'}}/>
          <i className="ll-aspnet-warning" style={{width:row.warnings/max*100+'%'}}/><i className="ll-asp-other" style={{width:(row.count-row.errors-row.warnings)/max*100+'%'}}/></span>
          <small>{row.errors} errores · {row.warnings} avisos</small></span><strong>{format.format(row.count)} &gt;</strong>
      </button></li>)}</ol> : <p className="ll-dash-empty">Sin datos estructurados para este desglose.</p>}
    {!!ranking.omitted && <p className="ll-dash-note">{format.format(ranking.omitted)} registros fuera del desglose limitado.</p>}
    <div className="ll-aspnet-legend"><span><i className="ll-aspnet-error" /> Error/Critical</span><span><i className="ll-aspnet-warning" /> Warning</span><span><i className="ll-asp-other" /> Otros</span></div>
  </section>;
}

export function AspnetCoreDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: AspnetCoreDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const d = summary.diagnostics;
  const metrics = [
    {label:'Eventos',value:result.parsedLines,detail:'Registros válidos del archivo',icon:'file',tone:'violet',filters:{aspnetRecord:'valid'}},
    {label:'Errores',value:summary.errors,detail:'Error y Critical',icon:'error',tone:'pink',filters:{level:ASPNET_CORE_ERROR_FILTER}},
    {label:'Avisos',value:summary.warnings,detail:'Nivel Warning',icon:'warning',tone:'orange',filters:{level:'Warning'}},
    {label:'Excepciones',value:summary.exceptions,detail:'En todos los niveles',icon:'critical',tone:'purple',filters:{exception:'with'}},
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{ASPNET_CORE_JSON_NAME}</h1><p>Diagnóstico nativo: niveles, categorías, EventId, excepciones y correlación de peticiones.</p></div>
      <div className="ll-dash-file ll-asp-file">
        <strong>{file.name}</strong><span>JSON Console · {formatFileSize(file.size)}</span><span>{format.format(result.invalidLines)} {result.invalidLines === 1 ? 'línea' : 'líneas'} sin interpretar</span>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de ASP.NET Core">{metrics.map(({filters,...metric})=>
      <div className="ll-asp-metric" key={metric.label}><MetricCard {...metric}/><button type="button" className="ll-asp-action" disabled={!metric.value}
        aria-label={'Ver '+metric.label} onClick={event=>setEditor({trigger:event.currentTarget,filters:filters as EditorFilterValues})}/></div>)}</section>
    <div className="ll-aspnet-rankings">
      <section className="ll-dash-panel ll-asp-wide" aria-labelledby="aspnet-timeline">
        <div className="ll-dash-panel-heading"><div><h2 id="aspnet-timeline">Errores y avisos en el tiempo</h2><p>Pulsa una barra para abrir el intervalo real en UTC.</p></div></div>
        {summary.withoutComparableDate > 0 && <p className="ll-dash-note">{format.format(summary.withoutComparableDate)} errores o avisos sin fecha con zona horaria no se incluyen en el gráfico.</p>}
        {summary.trend ? <TrendChart trend={summary.trend} open={setEditor}/> : <p className="ll-dash-empty">No hay errores ni avisos con una fecha comparable.</p>}
      </section>
      <Ranking id="aspnet-categories" title="Errores por categoría" filter="category" ranking={summary.categories} onOpen={setEditor} />
      <Ranking id="aspnet-events" title="Errores por EventId" filter="eventId" ranking={summary.eventIds} onOpen={setEditor} />
      <section className="ll-dash-panel" aria-label="Categoría y EventId"><h2>Incidencias por categoría + EventId</h2><p className="ll-asp-sub">Un mismo EventId puede significar algo distinto en cada categoría. Agrupación del par exacto en Error/Critical.</p>
        {d.pairs.length?<ol className="ll-asp-row-list">{d.pairs.map(row=><li key={JSON.stringify([row.category,row.eventId])}>
          <button type="button" className="ll-asp-row" onClick={event=>setEditor({trigger:event.currentTarget,line:row.firstLine,filters:{category:row.category,eventId:String(row.eventId),level:ASPNET_CORE_ERROR_FILTER}})}>
            <span><code>{row.category}</code><small>EventId {row.eventId}</small></span><strong>{format.format(row.count)} &gt;</strong></button>
        </li>)}</ol>:<p className="ll-dash-empty">Sin incidencias agrupadas.</p>}
        {!!d.omittedPairs&&<p className="ll-dash-note">{format.format(d.omittedPairs)} errores fuera del ranking limitado.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Niveles nativos"><h2>Niveles nativos</h2><p className="ll-asp-sub">Prioridad declarada por JSON Console, sin inferir por el mensaje.</p>
        <ul className="ll-asp-row-list">{['Trace','Debug','Information','Warning','Error','Critical'].map(level=><li key={level}><button type="button" className="ll-asp-row" disabled={!result.levelCounts[level]}
          onClick={event=>setEditor({trigger:event.currentTarget,filters:{level}})}><code>{level}</code><strong>{format.format(result.levelCounts[level]??0)} &gt;</strong></button></li>)}</ul>
      </section>
      <DiagnosticRows title="Tipos de excepción" description="Solo tipos .NET explícitos al inicio de Exception; todos los niveles." ranking={d.exceptionTypes} filter="exceptionType" open={setEditor}/>
      <DiagnosticRows title="Peticiones con incidencias" description="RequestId explícito e inequívoco de State/Scopes. Incluye actividad informativa; no mide duración ni demuestra causa." ranking={d.requests} filter="requestId" open={setEditor}/>
      <section className="ll-dash-panel" aria-labelledby="aspnet-recent">
        <div className="ll-dash-panel-heading"><div><h2 id="aspnet-recent">Últimos errores del archivo</h2><p>Orden físico, abre el registro con su contexto original.</p></div></div>
        {summary.recentErrors.length ? <ol className="ll-aspnet-list">
          {summary.recentErrors.map(({ line, eventId, category, level, message }) => <li key={line}>
            <button type="button" aria-label={'Abrir error de la línea ' + format.format(line)}
              onClick={event => setEditor({ trigger:event.currentTarget,line })}>
              <span>{message}<small>{level} · EventId {eventId} · {category}</small></span><strong>Ln {format.format(line)}</strong><span aria-hidden="true">&gt;</span>
            </button></li>)}
        </ol> : <p className="ll-dash-empty">Este archivo no contiene eventos Error ni Critical.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Contexto incompleto"><h2>Contexto incompleto</h2><p className="ll-asp-sub">No se inventan los datos ausentes ni se utiliza TraceId como RequestId.</p>
        <button type="button" className="ll-asp-row" disabled={!d.untypedExceptions} onClick={event=>setEditor({trigger:event.currentTarget,filters:{aspnetRecord:'untyped'}})}><code>Excepción sin tipo reconocido</code><strong>{format.format(d.untypedExceptions)} &gt;</strong></button>
        <button type="button" className="ll-asp-row" disabled={result.parsedLines===d.withRequest} onClick={event=>setEditor({trigger:event.currentTarget,filters:{aspnetRecord:'no-request'}})}><code>Sin RequestId inequívoco</code><strong>{format.format(result.parsedLines-d.withRequest)} &gt;</strong></button>
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={ASPNET_CORE_JSON_FORMAT} format={ASPNET_CORE_JSON_NAME} problem={null}
    totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line}
    filterChoices={{aspnetWindow:editor.filters?.aspnetWindow&&editor.windowLabel?[{value:editor.filters.aspnetWindow,label:editor.windowLabel}]:[]}}
    onBack={()=>{setEditor(null);requestAnimationFrame(()=>editor.trigger.focus({preventScroll:true}));}}/>}
  </>;
}
