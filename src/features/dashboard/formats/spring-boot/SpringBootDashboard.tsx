import { useState } from 'react';
import { SPRING_BOOT_FORMAT, SPRING_BOOT_NAME } from '../../../../core/logs/parsers/springBoot.parser';
import { TOMCAT_CATALINA_FORMAT, TOMCAT_CATALINA_NAME } from '../../../../core/logs/parsers/tomcatCatalina.parser';
import type { SpringBootRank, SpringBootTrend } from '../../../../core/logs/analysis/springBootDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { LogProcessingResult } from '../../../../core/logs/processing/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './SpringBootDashboard.css';

type Props = DashboardProps & { summary: NonNullable<LogProcessingResult['springBoot']> };
const number = new Intl.NumberFormat('es-ES');
const date = new Intl.DateTimeFormat('es-ES', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC',
});

function TrendChart({ trend, open }: { trend: SpringBootTrend; open?: (key: string, label: string, trigger: HTMLButtonElement) => void }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0];
  const last = trend.buckets[trend.buckets.length - 1];
  const intervalSeconds = trend.stepMs / 1000;
  return <section className="ll-spring-trend">
    <h3>{trend.clock === 'utc' ? 'Hora UTC' : 'Hora del registro (sin zona horaria)'}</h3>
    <p>{number.format(intervalSeconds)} {intervalSeconds === 1 ? 'segundo' : 'segundos'} por barra</p>
    <div className="ll-spring-legend"><span>Errores</span><span>Avisos</span></div>
    <div className="ll-spring-chart" aria-hidden={open ? undefined : true}>
      {trend.buckets.map(({ time, errors, warnings }) => {
        const label = date.format(time) + ': ' + number.format(errors) + ' errores, ' + number.format(warnings) + ' avisos';
        const bars = <><span className="ll-spring-bar--error" style={{ height: 100 * errors / peak + '%' }} />
          <span className="ll-spring-bar--warn" style={{ height: 100 * warnings / peak + '%' }} /></>;
        return open ? <button type="button" className="ll-spring-column" key={time} title={label} aria-label={label} disabled={!errors && !warnings}
          onClick={event => open(trend.clock + ':' + time + ':' + (time + trend.stepMs), label, event.currentTarget)}>{bars}</button>
          : <div className="ll-spring-column" key={time} title={label}>{bars}</div>;
      })}
    </div>
    <div className="ll-spring-axis"><time>{date.format(first.time)}</time>{last.time !== first.time && <time>{date.format(last.time)}</time>}</div>
    <details className="ll-spring-data">
      <summary>Ver datos del gráfico</summary>
      <table>
        <thead><tr><th scope="col">Inicio del tramo</th><th scope="col">Errores</th><th scope="col">Avisos</th></tr></thead>
        <tbody>{trend.buckets.map(({ time, errors, warnings }) => <tr key={time}>
          <th scope="row">{date.format(time)}</th><td>{number.format(errors)}</td><td>{number.format(warnings)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </section>;
}

function Ranking({ id, title, description, empty, ranking, filter, onOpen, errorLevel }: {
  id: string;
  title: string;
  description: string;
  empty: string;
  ranking: SpringBootRank;
  filter: 'logger' | 'exceptionClass';
  errorLevel: string;
  onOpen: (filters: EditorFilterValues, trigger: HTMLButtonElement) => void;
}) {
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-dash-panel-heading"><div><h2 id={id}>{title}</h2><p>{description}</p></div></div>
    {ranking.groups.length > 0 ? <ol className="ll-spring-ranking">
      {ranking.groups.map(({ name, count }) => <li key={name}>
        <button type="button" onClick={event => onOpen({ level: errorLevel, [filter]: name }, event.currentTarget)}
          aria-label={'Ver errores de ' + name + ' (' + number.format(count) + ')'}>
          <span>{name}</span><strong>{number.format(count)}</strong><span aria-hidden="true">→</span>
        </button>
      </li>)}
    </ol> : <p className="ll-dash-empty">{empty}</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">
      Ranking parcial: {number.format(ranking.omittedEvents)} errores no entraron en este listado. Los recuentos de los grupos mostrados son exactos.
    </p>}
  </section>;
}

export function SpringBootDashboard(props: Props) {
  return <JavaTraceDashboard {...props} />;
}

export function TomcatCatalinaDashboard(props: Props) {
  return <JavaTraceDashboard {...props} tomcat />;
}

function JavaTraceDashboard({ file, result, summary, onNewFile, tomcat = false }: Props & { tomcat?: boolean }) {
  const [editor, setEditor] = useState<{ filters?: EditorFilterValues; line?: number; trigger: HTMLButtonElement; windowLabel?: string } | null>(null);
  const open = (filters: EditorFilterValues, trigger: HTMLButtonElement) => setEditor({ filters, trigger });
  const errorLevel = tomcat ? 'SEVERE' : 'ERROR';
  const warningLevel = tomcat ? 'WARNING' : 'WARN';
  const formatId = tomcat ? TOMCAT_CATALINA_FORMAT : SPRING_BOOT_FORMAT;
  const name = tomcat ? TOMCAT_CATALINA_NAME : SPRING_BOOT_NAME;
  const errors = result.levelCounts[errorLevel] ?? 0;
  const warnings = result.levelCounts[warningLevel] ?? 0;
  const { trends, loggers, exceptions, spring } = summary.dashboard;
  const metrics = [
    { label: 'Eventos', value: summary.events, detail: 'Cada traza cuenta una vez', icon: 'file', tone: 'violet', filters: { springRecord: 'valid' } },
    { label: 'Errores', value: errors, detail: 'Nivel ' + errorLevel, icon: 'error', tone: 'pink', filters: { level: errorLevel } },
    { label: 'Avisos', value: warnings, detail: 'Nivel ' + warningLevel, icon: 'warning', tone: 'orange', filters: { level: warningLevel } },
    { label: 'Eventos con traza', value: summary.eventsWithTrace, detail: 'Con contexto Java', icon: 'critical', tone: 'purple', filters: { springRecord: 'trace' } },
  ] as const;
  const threadMax = Math.max(1, ...(spring?.threads.map(row => row.errors + row.warnings) ?? []));
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{name}</h1>
        <p>{tomcat ? 'Diagnóstico nativo de Catalina/JULI: niveles, clase de origen y trazas Java.' : 'Diagnóstico Logback: niveles, loggers, hilos de ejecución, excepciones y trazas Java.'}</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <span>{number.format(result.invalidLines)} {result.invalidLines === 1 ? 'línea' : 'líneas'} sin interpretar</span>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de eventos">
      {metrics.map(({ filters, ...metric }) => <div className="ll-spring-metric" key={metric.label}>
        <MetricCard {...metric} />{!tomcat && <button type="button" className="ll-spring-action" disabled={!metric.value}
          aria-label={'Ver ' + metric.label} onClick={event => open(filters as EditorFilterValues, event.currentTarget)} />}
      </div>)}
    </section>
    <section className="ll-dash-panel" aria-labelledby="spring-timeline">
      <div className="ll-dash-panel-heading"><div><h2 id="spring-timeline">Errores y avisos en el tiempo</h2>
        <p>Recuentos de todo el archivo, no solo de los registros visibles en el editor.</p></div></div>
      {trends.length > 0
        ? trends.map((trend) => <TrendChart key={trend.clock} trend={trend} open={tomcat ? undefined : (key, label, trigger) => setEditor({ trigger, filters: { springRecord: 'incident', springWindow: key }, windowLabel: label })} />)
        : <p className="ll-dash-empty">Este archivo no contiene errores ni avisos con fecha.</p>}
    </section>
    <div className="ll-spring-rankings">
      <Ranking id="spring-exceptions" title="Excepciones más repetidas" description={`Hasta 10 clases principales en eventos ${errorLevel}.`}
        empty="No se reconocieron clases de excepción en los errores." ranking={exceptions} filter="exceptionClass" onOpen={open} errorLevel={errorLevel} />
      <Ranking id="spring-loggers" title={tomcat ? "Clases de origen con más errores" : "Loggers con más errores"} description={`Hasta 10 ${tomcat ? "clases de origen" : "loggers"}, por número de eventos ${errorLevel}.`}
        empty={tomcat ? "No hay clases de origen con errores." : "No hay loggers con errores."} ranking={loggers} filter="logger" onOpen={open} errorLevel={errorLevel} />
      {!tomcat && <><section className="ll-dash-panel" aria-label="Hilos con incidencias"><h2>Hilos con incidencias</h2>
        <p className="ll-sp-sub">Hilos registrados en ERROR o WARN. No mide saturación ni causa del fallo.</p>
        {spring?.threads.length ? <ul className="ll-sp-list">{spring.threads.map(row => <li key={row.name}>
          <button type="button" className="ll-sp-row" onClick={event => setEditor({ trigger: event.currentTarget, line: row.firstLine, filters: { springThread: row.name, springRecord: 'incident' } })}>
            <span><code>{row.name}</code><span className="ll-sp-track"><i className="ll-spring-bar--error" style={{ width: row.errors / threadMax * 100 + '%' }} /><i className="ll-spring-bar--warn" style={{ width: row.warnings / threadMax * 100 + '%' }} /></span>
              <small>{row.errors} ERROR · {row.warnings} WARN</small></span><strong>{number.format(row.errors + row.warnings)} &gt;</strong>
          </button></li>)}</ul> : <p className="ll-dash-empty">Sin hilos con incidencias.</p>}
        {!!spring?.omittedThreads && <p className="ll-dash-note">{number.format(spring.omittedThreads)} incidencias fuera del ranking limitado.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Niveles Logback"><h2>Niveles nativos Logback</h2>
        <p className="ll-sp-sub">Niveles de la cabecera. Una traza Java no convierte un INFO o DEBUG en error.</p>
        <ul className="ll-sp-list">{['TRACE','DEBUG','INFO','WARN','ERROR'].map(level => <li key={level}><button type="button" className="ll-sp-row" disabled={!result.levelCounts[level]}
          onClick={event => open({ level }, event.currentTarget)}><code>{level}</code><strong>{number.format(result.levelCounts[level] ?? 0)} &gt;</strong></button></li>)}</ul>
      </section>
      <section className="ll-dash-panel ll-sp-wide" aria-label="Últimas incidencias"><h2>Últimas incidencias</h2>
        <p className="ll-sp-sub">Orden del archivo, no cronológico si se mezclan relojes. Cada fila abre la cabecera original; el rango incluye la traza reconocida.</p>
        {spring?.latest.length ? <ol className="ll-sp-list">{spring.latest.map(row => <li key={row.line}>
          <button type="button" className="ll-sp-row ll-sp-event" onClick={event => setEditor({ trigger: event.currentTarget, line: row.line })}>
            <b className={row.level === 'ERROR' ? 'll-sp-error' : 'll-sp-warn'}>{row.level}</b>
            <span><code>{row.message}</code><small>{row.logger} · {row.thread}</small><small>{row.time.replace('T', ' ')}{row.time.endsWith('Z') ? ' UTC' : ' (hora del registro)'}{row.exception ? ' · ' + row.exception : ''}</small></span>
            <strong>Línea {number.format(row.line)}{row.endLine > row.line ? '–' + number.format(row.endLine) : ''} &gt;</strong>
          </button></li>)}</ol> : <p className="ll-dash-empty">Sin incidencias ERROR ni WARN.</p>}
      </section></>}
    </div>
    {result.invalidLines > 0 && <p className="ll-dash-note">
      {number.format(result.invalidLines)} líneas sin interpretar. Puedes verlas en el archivo completo.
    </p>}
    {editor && <LogExplorer file={file} formatId={formatId} format={name}
      problem={null} totalRecords={summary.events} initialLine={editor.line} initialFilters={editor.filters}
      filterChoices={{ springThread: spring?.threads.map(row => ({ value: row.name, label: row.name })) ?? [],
        springWindow: editor.filters?.springWindow && editor.windowLabel ? [{ value: editor.filters.springWindow, label: editor.windowLabel }] : [] }}
      onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </DashboardLayout>;
}
