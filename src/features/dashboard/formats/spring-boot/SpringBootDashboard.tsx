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

function TrendChart({ trend }: { trend: SpringBootTrend }) {
  const peak = Math.max(1, ...trend.buckets.map(({ errors, warnings }) => errors + warnings));
  const first = trend.buckets[0];
  const last = trend.buckets[trend.buckets.length - 1];
  const intervalSeconds = trend.stepMs / 1000;
  return <section className="ll-spring-trend">
    <h3>{trend.clock === 'utc' ? 'Hora UTC' : 'Hora del registro (sin zona horaria)'}</h3>
    <p>{number.format(intervalSeconds)} {intervalSeconds === 1 ? 'segundo' : 'segundos'} por barra</p>
    <div className="ll-spring-legend"><span>Errores</span><span>Avisos</span></div>
    <div className="ll-spring-chart" aria-hidden="true">
      {trend.buckets.map(({ time, errors, warnings }) => (
        <div className="ll-spring-column" key={time} title={date.format(time) + ': ' + number.format(errors) + ' errores, ' + number.format(warnings) + ' avisos'}>
          <span className="ll-spring-bar--error" style={{ height: 100 * errors / peak + '%' }} />
          <span className="ll-spring-bar--warn" style={{ height: 100 * warnings / peak + '%' }} />
        </div>
      ))}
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
  onOpen: (filters: EditorFilterValues) => void;
}) {
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-dash-panel-heading"><div><h2 id={id}>{title}</h2><p>{description}</p></div></div>
    {ranking.groups.length > 0 ? <ol className="ll-spring-ranking">
      {ranking.groups.map(({ name, count }) => <li key={name}>
        <button type="button" onClick={() => onOpen({ level: errorLevel, [filter]: name })}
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
  const [editor, setEditor] = useState<EditorFilterValues | null>(null);
  const errorLevel = tomcat ? 'SEVERE' : 'ERROR';
  const warningLevel = tomcat ? 'WARNING' : 'WARN';
  const formatId = tomcat ? TOMCAT_CATALINA_FORMAT : SPRING_BOOT_FORMAT;
  const name = tomcat ? TOMCAT_CATALINA_NAME : SPRING_BOOT_NAME;
  const errors = result.levelCounts[errorLevel] ?? 0;
  const warnings = result.levelCounts[warningLevel] ?? 0;
  const { trends, loggers, exceptions } = summary.dashboard;
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div>
        <h1>{name}</h1>
        <p>{tomcat ? 'Diagnóstico nativo de Catalina/JULI: niveles, clase de origen y trazas Java.' : 'Identifica cuándo falló la aplicación y abre los registros para ver la causa.'}</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir en el editor</button>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de eventos">
      <MetricCard label="Eventos" value={summary.events} detail="Cada traza cuenta una vez" icon="file" tone="violet" />
      <MetricCard label="Errores" value={errors} detail={`Nivel ${errorLevel}`} icon="error" tone="pink" />
      <MetricCard label="Avisos" value={warnings} detail={`Nivel ${warningLevel}`} icon="warning" tone="orange" />
      <MetricCard label="Eventos con traza" value={summary.eventsWithTrace} detail="Con contexto Java" icon="critical" tone="purple" />
    </section>
    <section className="ll-dash-panel" aria-labelledby="spring-timeline">
      <div className="ll-dash-panel-heading"><div><h2 id="spring-timeline">Errores y avisos en el tiempo</h2>
        <p>Recuentos de todo el archivo, no solo de los registros visibles en el editor.</p></div></div>
      {trends.length > 0
        ? trends.map((trend) => <TrendChart key={trend.clock} trend={trend} />)
        : <p className="ll-dash-empty">Este archivo no contiene errores ni avisos con fecha.</p>}
    </section>
    <div className="ll-spring-rankings">
      <Ranking id="spring-exceptions" title="Excepciones más repetidas" description={`Hasta 10 clases principales en eventos ${errorLevel}.`}
        empty="No se reconocieron clases de excepción en los errores." ranking={exceptions} filter="exceptionClass" onOpen={setEditor} errorLevel={errorLevel} />
      <Ranking id="spring-loggers" title={tomcat ? "Clases de origen con más errores" : "Loggers con más errores"} description={`Hasta 10 ${tomcat ? "clases de origen" : "loggers"}, por número de eventos ${errorLevel}.`}
        empty={tomcat ? "No hay clases de origen con errores." : "No hay loggers con errores."} ranking={loggers} filter="logger" onOpen={setEditor} errorLevel={errorLevel} />
    </div>
    {result.invalidLines > 0 && <p className="ll-dash-note">
      {number.format(result.invalidLines)} líneas sin interpretar. Puedes verlas en el archivo completo.
    </p>}
    {editor && <LogExplorer file={file} formatId={formatId} format={name}
      problem={null} totalRecords={summary.events} initialFilters={editor} onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
