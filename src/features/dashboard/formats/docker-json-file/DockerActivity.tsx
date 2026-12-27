import { useState } from 'react';
import { dockerChartSeries, dockerWindowKey, type DockerJsonSummary } from '../../../../core/logs/analysis/dockerJsonSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';

const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const clock = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' });
const periods = [['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h']] as const;
export type DockerTarget = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues; windowLabel?: string };
type Open = (target: DockerTarget) => void;

export function DockerActivity({ summary, open }: { summary: DockerJsonSummary; open: Open }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all');
  const { buckets, stepMs } = dockerChartSeries(summary.temporal[period]);
  const max = Math.max(1, ...buckets.map(bucket => bucket.stdout + bucket.stderr));
  const highestStderr = Math.max(0, ...buckets.map(bucket => bucket.stderr));
  const stderrPeak = buckets.find(bucket => bucket.stderr === highestStderr && highestStderr > 0);
  const openWindow = (time: number, trigger: HTMLButtonElement, stderrOnly = false) => open({
    trigger, filters: { dockerWindow: dockerWindowKey(time, time + stepMs), ...(stderrOnly ? { stream: 'stderr' } : {}) },
    windowLabel: dt.format(time) + ' – ' + dt.format(time + stepMs) + ' UTC',
  });
  return <section className="ll-dash-panel ll-docker-activity">
    <div className="ll-docker-heading"><div><h2>Actividad por flujo</h2><p>Volumen de registros por tramo UTC, incluidos intervalos sin actividad.</p></div>
      <div className="ll-win-periods" aria-label="Intervalo temporal">{periods.map(([id,label]) => <button key={id} type="button" aria-pressed={id === period} onClick={() => setPeriod(id)}>{label}</button>)}</div></div>
    {!buckets.length ? <p className="ll-dash-empty">No hay registros en este intervalo.</p> : <>
      <div className="ll-docker-legend"><span><i className="ll-docker-stdout" />stdout</span><span><i className="ll-docker-stderr" />stderr</span><small>{nf.format(stepMs / 1000)} s por tramo</small></div>
      <div className="ll-docker-chart-scroll"><div className="ll-docker-chart" style={{ gridTemplateColumns: 'repeat(' + buckets.length + ', minmax(0, 1fr))' }}>
        {buckets.map((bucket,i) => <button key={bucket.time} type="button" className="ll-docker-bucket" disabled={!bucket.stdout && !bucket.stderr}
          title={dt.format(bucket.time) + ' UTC · ' + bucket.stdout + ' stdout / ' + bucket.stderr + ' stderr'}
          aria-label={dt.format(bucket.time) + ' UTC, ' + bucket.stdout + ' stdout, ' + bucket.stderr + ' stderr'}
          onClick={event => openWindow(bucket.time, event.currentTarget)}>
          <span className="ll-docker-column"><i className="ll-docker-stdout" style={{ height: bucket.stdout / max * 100 + '%' }} /><i className="ll-docker-stderr" style={{ height: bucket.stderr / max * 100 + '%' }} /></span>
          <small>{i % Math.max(1, Math.ceil(buckets.length / 5)) === 0 ? clock.format(bucket.time).slice(0,5) : ''}</small>
        </button>)}
      </div></div>
      <div className="ll-docker-axis"><time>{dt.format(buckets[0].time)}</time><time>{dt.format(buckets.at(-1)!.time + stepMs)}</time></div>
      {stderrPeak && <button className="ll-docker-peak" type="button" onClick={event => openWindow(stderrPeak.time, event.currentTarget, true)}>
        <span><small>Mayor concentración de stderr</small><strong>{nf.format(stderrPeak.stderr)} registros</strong></span><span>{dt.format(stderrPeak.time)} UTC ↗</span>
      </button>}
      <details className="ll-win-data"><summary>Ver datos del gráfico</summary><div><table><thead><tr><th>Tramo UTC</th><th>stdout</th><th>stderr</th></tr></thead>
        <tbody>{buckets.map(bucket => <tr key={bucket.time}><th scope="row"><button className="ll-docker-link" type="button" disabled={!bucket.stdout && !bucket.stderr} onClick={event => openWindow(bucket.time, event.currentTarget)}>{dt.format(bucket.time)}</button></th><td>{nf.format(bucket.stdout)}</td><td>{nf.format(bucket.stderr)}</td></tr>)}</tbody></table></div></details>
    </>}
  </section>;
}
