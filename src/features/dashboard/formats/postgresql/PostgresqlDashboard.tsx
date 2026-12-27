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

type Target = { filters?: EditorFilterValues; line?: number; trigger: HTMLButtonElement; windowLabel?: string };
type Open = (target: Target) => void;
const nf = new Intl.NumberFormat('es-ES');
const ms = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const codeLabels: Record<string, string> = {
  '23505': 'Clave duplicada', '23503': 'Clave externa', '23502': 'Valor nulo no permitido',
  '40P01': 'Interbloqueo', '40001': 'Fallo de serialización', '57014': 'Consulta cancelada',
  '53300': 'Demasiadas conexiones', '53100': 'Disco lleno', '08006': 'Fallo de conexión',
  '42501': 'Permisos insuficientes', '28P01': 'Autenticación fallida', '42P01': 'Tabla inexistente',
};

function TrendChart({ trend, open }: { trend: ErrorWarningSeries<string>; open: Open }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0];
  const last = trend.buckets.at(-1)!;
  const label = trend.clock === 'utc' ? 'UTC' : trend.clock.slice(6) + ' · hora del registro';
  const select = (trigger: HTMLButtonElement, time: number) => open({
    trigger, filters: { pgRecord: 'incident', pgWindow: [trend.clock, time, time + trend.stepMs].join(':') },
    windowLabel: date.format(time) + ' · ' + label,
  });
  return <section className="ll-pg-trend">
    <div className="ll-pg-legend"><strong>{label}</strong><span><i className="ll-pg-error" /> Errores</span><span><i className="ll-pg-warning" /> Avisos</span><small>{nf.format(trend.stepMs / 1000)} s / tramo</small></div>
    <div className="ll-pg-chart">
      {trend.buckets.map(({ time, errors, warnings }) => <button key={time} type="button" className="ll-pg-column"
        disabled={!errors && !warnings} aria-label={date.format(time) + ': ' + nf.format(errors) + ' errores / ' + nf.format(warnings) + ' avisos'}
        title={date.format(time) + ': ' + nf.format(errors) + ' errores / ' + nf.format(warnings) + ' avisos'}
        onClick={event => select(event.currentTarget, time)}>
        <span className="ll-pg-error" style={{ height: 100 * errors / peak + '%' }} />
        <span className="ll-pg-warning" style={{ height: 100 * warnings / peak + '%' }} />
      </button>)}
    </div>
    <div className="ll-pg-axis"><time>{date.format(first.time)}</time>{last.time !== first.time && <time>{date.format(last.time)}</time>}</div>
    <details><summary>Ver datos del gráfico</summary>
      <table><thead><tr><th scope="col">Inicio del tramo</th><th scope="col">Errores</th><th scope="col">Avisos</th></tr></thead>
        <tbody>{trend.buckets.map(({ time, errors, warnings }) => <tr key={time}><th scope="row"><button type="button"
          className="ll-pg-link" disabled={!errors && !warnings} onClick={event => select(event.currentTarget, time)}>{date.format(time)}</button></th>
          <td>{nf.format(errors)}</td><td>{nf.format(warnings)}</td></tr>)}</tbody></table>
    </details>
  </section>;
}

function Ranking({ id, title, filter, ranking, open }: {
  id: string; title: string; filter: 'database' | 'sqlState'; ranking: PostgresqlRank; open: Open;
}) {
  const max = ranking.groups[0]?.count || 1;
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-pg-heading"><div><h2 id={id}>{title}</h2><p>Hasta 10 grupos con más errores registrados.</p></div><span>{filter === 'sqlState' ? 'SQLSTATE' : 'BASES DE DATOS'}</span></div>
    {ranking.groups.length ? <ol className="ll-pg-ranking">
      {ranking.groups.map(({ name, count }) => <li key={name}><button type="button"
        aria-label={'Ver errores de ' + name + ' (' + nf.format(count) + ')'}
        onClick={event => open({ trigger: event.currentTarget, filters: { level: POSTGRESQL_ERROR_FILTER, [filter]: name } })}>
        <span className="ll-pg-rank-body"><span><code>{name}</code>{filter === 'sqlState' && <small>{codeLabels[name] ?? 'Código del servidor'}</small>}</span>
          <span className="ll-pg-rank-track"><i style={{ width: count / max * 100 + '%' }} /></span></span>
        <strong>{nf.format(count)}</strong><span aria-hidden="true">›</span>
      </button></li>)}
    </ol> : <p className="ll-dash-empty">No hay errores con este dato en el archivo.</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">
      Ranking parcial: {nf.format(ranking.omittedEvents)} errores no entraron en el desglose. Los recuentos mostrados son exactos.
    </p>}
  </section>;
}

export function PostgresqlDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: PostgresqlDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const levels = [...new Set([POSTGRESQL_ERROR_FILTER, ...Object.keys(result.levelCounts).sort()])]
    .map((value) => ({ value, label: value === POSTGRESQL_ERROR_FILTER ? 'Errores (ERROR, FATAL, PANIC)' : value }));
  const metrics = [
    { label: 'Eventos', value: result.parsedLines, detail: 'Registros JSON válidos', icon: 'file', tone: 'violet', filters: { pgRecord: 'valid' } },
    { label: 'Errores', value: summary.errors, detail: 'ERROR, FATAL y PANIC', icon: 'error', tone: 'pink', filters: { level: POSTGRESQL_ERROR_FILTER } },
    { label: 'Avisos', value: summary.warnings, detail: 'Nivel WARNING', icon: 'warning', tone: 'orange', filters: { level: 'WARNING' } },
    { label: 'Consultas medidas', value: summary.timedStatements, detail: 'SQL con duración explícita', icon: 'trend', tone: 'purple', filters: { pgRecord: 'timed' } },
  ] as const;
  const slowest = summary.slowest[0]?.durationMs || 1;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{POSTGRESQL_JSON_NAME}</h1><p>Diagnóstico de incidencias SQL, bases de datos afectadas y consultas registradas con duración.</p></div>
      <div className="ll-dash-file ll-pg-file"><strong>{file.name}</strong><span>JSONLOG · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de PostgreSQL">
      {metrics.map(({ filters, ...metric }) => <div className="ll-pg-metric" key={metric.label}><MetricCard {...metric} />
        <button type="button" className="ll-pg-metric-action" disabled={!metric.value} aria-label={'Ver ' + metric.label + ' en el editor'}
          onClick={event => setEditor({ trigger: event.currentTarget, filters: filters as EditorFilterValues })}/></div>)}
    </section>
    <section className="ll-dash-panel ll-pg-timeline" aria-labelledby="pg-timeline">
      <div className="ll-pg-heading"><div><h2 id="pg-timeline">Actividad de incidencias</h2>
        <p>Selecciona un tramo para ver los errores y avisos originales. Las zonas locales se mantienen separadas.</p></div><span>INCIDENCIAS</span></div>
      {summary.trends.length ? summary.trends.map((trend) => <TrendChart key={trend.clock} trend={trend} open={setEditor} />)
        : <p className="ll-dash-empty">No hay errores ni avisos con fecha.</p>}
      {summary.omittedTrendEvents > 0 && <p className="ll-dash-note">
        {nf.format(summary.omittedTrendEvents)} eventos de zonas adicionales aparecen solo en los totales.
      </p>}
    </section>
    <div className="ll-pg-rankings">
      <Ranking id="pg-sqlstate" title="Causas por SQLSTATE" filter="sqlState" ranking={summary.sqlStates} open={setEditor} />
      <Ranking id="pg-databases" title="Bases de datos afectadas" filter="database" ranking={summary.databases} open={setEditor} />
    </div>
    <section className="ll-dash-panel" aria-labelledby="pg-slowest">
      <div className="ll-pg-heading"><div><h2 id="pg-slowest">Consultas con mayor duración</h2>
        <p>{nf.format(summary.timedStatements)} registros con SQL y duración. No incluye Parse, Bind ni duraciones sin consulta.</p>
      </div><span>TOP 10 · ms</span></div>
      {summary.timedStatements > 0 ? <ol className="ll-pg-ranking ll-pg-slowest">
        {summary.slowest.map(({ line, durationMs, database, excerpt }) => <li key={line}>
          <button type="button" aria-label={'Abrir consulta de la línea ' + nf.format(line)}
            onClick={event => setEditor({ trigger: event.currentTarget, line })}>
            <span className="ll-pg-rank-body"><span><code>{excerpt}</code><small>{database ?? 'Base no registrada'} · Línea {nf.format(line)}</small></span>
              <span className="ll-pg-rank-track"><i style={{width:durationMs / slowest * 100 + '%'}}/></span></span>
            <strong>{ms.format(durationMs)} ms</strong><span aria-hidden="true">›</span>
          </button>
        </li>)}
      </ol> : <p className="ll-dash-empty">El archivo no contiene consultas con una duración identificable.</p>}
    </section>
  </DashboardLayout>
    {editor && <LogExplorer file={file} formatId={POSTGRESQL_JSON_FORMAT} format={POSTGRESQL_JSON_NAME} problem={null}
      totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line}
      filterChoices={{ level: levels, pgWindow: editor.filters?.pgWindow && editor.windowLabel ? [{value:editor.filters.pgWindow,label:editor.windowLabel}] : [] }}
      onBack={() => {setEditor(null);requestAnimationFrame(() => editor.trigger.focus({preventScroll:true}));}} />}
  </>;
}