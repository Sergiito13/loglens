import { PHP_FPM_SLOW_NAME } from '../../../../core/logs/parsers/phpFpmSlowSyntax';
import type { PhpFpmSlowDashboardSummary, PhpFpmSlowRank } from '../../../../core/logs/analysis/phpFpmSlowDashboardSummary';
import type { PhpFpmSlowProcessingSummary } from '../../../../core/logs/processing/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './PhpFpmSlowDashboard.css';

type Props = DashboardProps & { summary: PhpFpmSlowProcessingSummary; dashboard: PhpFpmSlowDashboardSummary };
const number = new Intl.NumberFormat('es-ES');
const wallTime = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' });

function Ranking({ title, ranking }: { title: string; ranking: PhpFpmSlowRank }) {
  return <section className="ll-dash-panel">
    <h2>{title}</h2>
    {ranking.groups.length > 0 ? <ol className="ll-fpm-rank">
      {ranking.groups.map(({ name, count }) => <li key={name}><span title={name}>{name}</span><strong>{number.format(count)}</strong></li>)}
    </ol> : <p className="ll-dash-empty">No hay datos para este desglose.</p>}
    {ranking.omitted > 0 && <p className="ll-dash-note">
      Desglose parcial: {number.format(ranking.omitted)} trazas no pudieron agruparse. Sus eventos siguen en el total.
    </p>}
  </section>;
}

export function PhpFpmSlowDashboard({ file, result, summary, dashboard, onNewFile }: Props) {
  const { buckets, stepMs } = dashboard.timeline;
  const peak = Math.max(1, ...buckets.map(({ count }) => count));
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>{PHP_FPM_SLOW_NAME}</h1>
        <p>Identifica dónde estaba PHP cuando la petición superó el umbral. El log no registra su duración total.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de PHP-FPM">
      <MetricCard label="Trazas" value={summary.events} detail="Una por cada bloque válido" icon="file" tone="violet" />
      <MetricCard label="Llamadas registradas" value={summary.frames} detail="Líneas de pila de todas las trazas" icon="critical" tone="purple" />
      <MetricCard label="Volcados fallidos" value={summary.dumpFailures} detail="PHP indicó un fallo al volcar la traza" icon="warning" tone="orange" />
      <MetricCard label="Líneas no reconocidas" value={result.invalidLines} detail="Fuera de los bloques válidos" icon="error" tone="pink" />
    </section>
    <section className="ll-dash-panel" aria-labelledby="fpm-timeline">
      <h2 id="fpm-timeline">Trazas en el tiempo</h2>
      <p>Hora del servidor, sin zona horaria. {number.format(stepMs / 3_600_000)} h por barra.</p>
      {buckets.length ? <>
        <div className="ll-fpm-chart" aria-hidden="true">
          {buckets.map(({ time, count }) => <div key={time} title={wallTime.format(time) + ': ' + number.format(count)}
            style={{ height: 100 * count / peak + '%' }} />)}
        </div>
        <div className="ll-fpm-axis"><span>{wallTime.format(buckets[0].time)}</span>
          {buckets.length > 1 && <span>{wallTime.format(buckets.at(-1)!.time)}</span>}</div>
        <details><summary>Ver datos del gráfico</summary><table className="ll-fpm-table">
          <thead><tr><th scope="col">Inicio del tramo</th><th scope="col">Trazas</th></tr></thead>
          <tbody>{buckets.map(({ time, count }) => <tr key={time}><th scope="row">{wallTime.format(time)}</th><td>{number.format(count)}</td></tr>)}</tbody>
        </table></details>
      </> : <p className="ll-dash-empty">No hay trazas fechadas.</p>}
    </section>
    <div className="ll-fpm-rankings">
      <Ranking title="Trazas por pool" ranking={dashboard.pools} />
      <Ranking title="Scripts de entrada más repetidos" ranking={dashboard.scripts} />
      <Ranking title="Funciones en el primer marco" ranking={dashboard.functions} />
      <Ranking title="Archivos en el primer marco" ranking={dashboard.files} />
    </div>
    <section className="ll-dash-panel">
      <h2>Últimas trazas del archivo</h2>
      {dashboard.recent.length > 0 ? <ol className="ll-fpm-rank">
        {dashboard.recent.map(({ line, script, pool, timestamp }) => <li key={line}>
          <div><span>{script}</span><small>{pool} · {timestamp}</small></div><strong>Línea {number.format(line)}</strong>
        </li>)}
      </ol> : <p className="ll-dash-empty">No hay trazas para mostrar.</p>}
    </section>
  </DashboardLayout>;
}
