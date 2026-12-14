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

type Target = { filters?: EditorFilterValues; line?: number };
const format = new Intl.NumberFormat('es-ES');
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });

function TrendChart({ trend }: { trend: NonNullable<AspnetCoreDashboardSummary['trend']> }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0];
  const last = trend.buckets.at(-1)!;
  return <>
    <div className="ll-aspnet-legend">
      <span>{format.format(trend.stepMs / 1000)} s por barra · UTC</span>
      <span><i className="ll-aspnet-error" /> Errores</span>
      <span><i className="ll-aspnet-warning" /> Avisos</span>
    </div>
    <div className="ll-aspnet-chart" aria-hidden="true">
      {trend.buckets.map(({ time, errors, warnings }) => <div key={time} className="ll-aspnet-column"
        title={date.format(time) + ': ' + format.format(errors) + ' errores / ' + format.format(warnings) + ' avisos'}>
        <span className="ll-aspnet-error" style={{ height: 100 * errors / peak + '%' }} />
        <span className="ll-aspnet-warning" style={{ height: 100 * warnings / peak + '%' }} />
      </div>)}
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
  ranking: AspnetRank; onOpen: (target: Target) => void;
}) {
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-dash-panel-heading"><div><h2 id={id}>{title}</h2><p>Hasta 10 grupos con más errores.</p></div></div>
    {ranking.groups.length ? <ol className="ll-aspnet-list">
      {ranking.groups.map(({ name, count }) => <li key={name}><button type="button"
        aria-label={'Ver errores de ' + name + ' (' + format.format(count) + ')'}
        onClick={() => onOpen({ filters: { level: ASPNET_CORE_ERROR_FILTER, [filter]: name } })}>
        <span>{name}</span><strong>{format.format(count)}</strong><span aria-hidden="true">›</span>
      </button></li>)}
    </ol> : <p className="ll-dash-empty">No hay errores para mostrar.</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">
      Desglose parcial: {format.format(ranking.omittedEvents)} errores superaron el límite de grupos. Los totales no cambian.
    </p>}
  </section>;
}

export function AspnetCoreDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: AspnetCoreDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{ASPNET_CORE_JSON_NAME}</h1><p>Detecta cuándo empezó el fallo y abre la línea que lo explica.</p></div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir en el editor</button>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de ASP.NET Core">
      <MetricCard label="Eventos" value={result.parsedLines} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.errors} detail="Error y Critical" icon="error" tone="pink" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel Warning" icon="warning" tone="orange" />
      <MetricCard label="Excepciones" value={summary.exceptions} detail="En todos los niveles" icon="critical" tone="purple" />
    </section>
    <div className="ll-aspnet-actions"><p className="ll-dash-note">{format.format(result.invalidLines)} líneas no interpretadas.</p>{summary.exceptions > 0 && <button type="button" className="ll-dash-new" onClick={() => setEditor({ filters: { exception: 'with' } })}>Ver eventos con excepción</button>}</div>
    <section className="ll-dash-panel" aria-labelledby="aspnet-timeline">
      <div className="ll-dash-panel-heading"><div><h2 id="aspnet-timeline">Errores y avisos en el tiempo</h2>
        <p>Las fechas del gráfico se muestran en UTC.</p></div></div>
      {summary.withoutComparableDate > 0 && <p className="ll-dash-note">{format.format(summary.withoutComparableDate)} errores o avisos sin fecha con zona horaria no se incluyen en el gráfico.</p>}
      {summary.trend ? <TrendChart trend={summary.trend} /> : <p className="ll-dash-empty">No hay errores ni avisos con una fecha comparable.</p>}
    </section>
    <div className="ll-aspnet-rankings">
      <Ranking id="aspnet-events" title="Errores por EventId" filter="eventId" ranking={summary.eventIds} onOpen={setEditor} />
      <Ranking id="aspnet-categories" title="Errores por categoría" filter="category" ranking={summary.categories} onOpen={setEditor} />
    </div>
    <section className="ll-dash-panel" aria-labelledby="aspnet-recent">
      <div className="ll-dash-panel-heading"><div><h2 id="aspnet-recent">Últimos errores del archivo</h2><p>Abre el registro con su contexto original.</p></div></div>
      {summary.recentErrors.length ? <ol className="ll-aspnet-list">
        {summary.recentErrors.map(({ line, eventId, category, level, message }) => <li key={line}>
          <button type="button" aria-label={'Abrir error de la línea ' + format.format(line)}
            onClick={() => setEditor({ line })}>
            <span>{message}<small>{level} · EventId {eventId} · {category}</small></span>
            <strong>Ln {format.format(line)}</strong><span aria-hidden="true">›</span>
          </button>
        </li>)}
      </ol> : <p className="ll-dash-empty">Este archivo no contiene eventos Error ni Critical.</p>}
    </section>
    {editor && <LogExplorer file={file} formatId={ASPNET_CORE_JSON_FORMAT} format={ASPNET_CORE_JSON_NAME} problem={null}
      totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line}
      onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
