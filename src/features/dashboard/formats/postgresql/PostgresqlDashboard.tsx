import { useState } from 'react';
import { POSTGRESQL_JSON_FORMAT, POSTGRESQL_JSON_NAME } from '../../../../core/logs/parsers/postgresqlJson.parser';
import { POSTGRESQL_ERROR_FILTER } from '../../../../core/editor/adapters/postgresqlJson.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { ErrorWarningSeries } from '../../../../core/logs/analysis/errorWarningTrend';
import type { PostgresqlDashboardSummary, PostgresqlRank } from '../../../../core/logs/analysis/postgresqlDashboardSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './PostgresqlDashboard.css';

type Target = { filters?: EditorFilterValues; line?: number };
const format = new Intl.NumberFormat('es-ES');
const milliseconds = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });

function TrendChart({ trend }: { trend: ErrorWarningSeries<string> }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0];
  const last = trend.buckets.at(-1)!;
  return <section className="ll-pg-trend">
    <h3>{trend.clock === 'utc' ? 'Hora UTC' : 'Hora del registro (' + trend.clock.slice(6) + ')'}</h3>
    <div className="ll-pg-legend"><span>{format.format(trend.stepMs / 1000)} s por barra</span><span><i className="ll-pg-error" /> Errores</span><span><i className="ll-pg-warning" /> Avisos</span></div>
    <div className="ll-pg-chart" aria-hidden="true">
      {trend.buckets.map(({ time, errors, warnings }) => <div key={time} className="ll-pg-column"
        title={date.format(time) + ': ' + format.format(errors) + ' errores / ' + format.format(warnings) + ' avisos'}>
        <span className="ll-pg-error" style={{ height: 100 * errors / peak + '%' }} />
        <span className="ll-pg-warning" style={{ height: 100 * warnings / peak + '%' }} />
      </div>)}
    </div>
    <div className="ll-pg-axis"><time>{date.format(first.time)}</time>{last.time !== first.time && <time>{date.format(last.time)}</time>}</div>
    <details><summary>Ver datos del gráfico</summary>
      <table><thead><tr><th scope="col">Inicio del tramo</th><th scope="col">Errores</th><th scope="col">Avisos</th></tr></thead>
        <tbody>{trend.buckets.map(({ time, errors, warnings }) => <tr key={time}><th scope="row">{date.format(time)}</th>
          <td>{format.format(errors)}</td><td>{format.format(warnings)}</td></tr>)}</tbody></table>
    </details>
  </section>;
}

function Ranking({ id, title, filter, ranking, onOpen }: {
  id: string; title: string; filter: 'database' | 'sqlState';
  ranking: PostgresqlRank; onOpen: (target: Target) => void;
}) {
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-dash-panel-heading"><div><h2 id={id}>{title}</h2><p>Hasta 10 grupos con más errores registrados.</p></div></div>
    {ranking.groups.length ? <ol className="ll-pg-ranking">
      {ranking.groups.map(({ name, count }) => <li key={name}><button type="button"
        aria-label={'Ver errores de ' + name + ' (' + format.format(count) + ')'}
        onClick={() => onOpen({ filters: { level: POSTGRESQL_ERROR_FILTER, [filter]: name } })}>
        <span>{name}</span><strong>{format.format(count)}</strong><span aria-hidden="true">›</span>
      </button></li>)}
    </ol> : <p className="ll-dash-empty">No hay errores con este dato en el archivo.</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">
      Ranking parcial: {format.format(ranking.omittedEvents)} errores no entraron en el desglose. Los recuentos mostrados son exactos.
    </p>}
  </section>;
}

export function PostgresqlDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: PostgresqlDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const level = [...new Set([POSTGRESQL_ERROR_FILTER, ...Object.keys(result.levelCounts).sort()])]
    .map((value) => ({ value, label: value === POSTGRESQL_ERROR_FILTER ? 'Errores (ERROR, FATAL, PANIC)' : value }));
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{POSTGRESQL_JSON_NAME}</h1><p>Localiza los problemas de base de datos y abre el registro que los explica.</p></div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir en el editor</button>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de PostgreSQL">
      <MetricCard label="Eventos" value={result.parsedLines} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.errors} detail="ERROR, FATAL y PANIC" icon="error" tone="pink" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel WARNING" icon="warning" tone="orange" />
      <MetricCard label="Líneas inválidas" value={result.invalidLines} detail="No contabilizadas como eventos" icon="critical" tone="purple" />
    </section>
    <section className="ll-dash-panel" aria-labelledby="pg-timeline">
      <div className="ll-dash-panel-heading"><div><h2 id="pg-timeline">Errores y avisos en el tiempo</h2>
        <p>Las zonas que no se pueden convertir a UTC se muestran por separado.</p></div></div>
      {summary.trends.length ? summary.trends.map((trend) => <TrendChart key={trend.clock} trend={trend} />)
        : <p className="ll-dash-empty">No hay errores ni avisos con fecha.</p>}
      {summary.omittedTrendEvents > 0 && <p className="ll-dash-note">
        {format.format(summary.omittedTrendEvents)} eventos de zonas adicionales aparecen solo en los totales.
      </p>}
    </section>
    <div className="ll-pg-rankings">
      <Ranking id="pg-sqlstate" title="Errores por código SQLSTATE" filter="sqlState" ranking={summary.sqlStates} onOpen={setEditor} />
      <Ranking id="pg-databases" title="Bases de datos con más errores" filter="database" ranking={summary.databases} onOpen={setEditor} />
    </div>
    {summary.timedStatements > 0 ? <section className="ll-dash-panel" aria-labelledby="pg-slowest">
      <div className="ll-dash-panel-heading"><div><h2 id="pg-slowest">Consultas con mayor duración registrada</h2>
        <p>{format.format(summary.timedStatements)} registros con SQL y duración. No incluye Parse, Bind ni duraciones sin consulta.</p>
      </div></div>
      <ol className="ll-pg-ranking">
        {summary.slowest.map(({ line, durationMs, database, excerpt }) => <li key={line}>
          <button type="button" aria-label={'Abrir consulta de la línea ' + format.format(line)}
            onClick={() => setEditor({ line })}>
            <span>{excerpt}{database && <small>{database}</small>}</span>
            <strong>{milliseconds.format(durationMs)} ms</strong><span aria-hidden="true">›</span>
          </button>
        </li>)}
      </ol>
    </section> : <p className="ll-dash-note">El archivo no contiene consultas con una duración identificable.</p>}
    {editor && <LogExplorer file={file} formatId={POSTGRESQL_JSON_FORMAT} format={POSTGRESQL_JSON_NAME} problem={null}
      totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line}
      filterChoices={{ level }} onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
