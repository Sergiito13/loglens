import { useState } from 'react';
import { HAPROXY_HTTP_NAME } from '../../../../core/logs/parsers/haproxyHttp.parser';
import { HAPROXY_PHASES, type HaproxyGroup, type HaproxyHttpSummary, type HaproxyServerGroup } from '../../../../core/logs/analysis/haproxyHttpSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import type { LogTimeData } from '../../../../core/logs/processing/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import '../windows-event-xml/WindowsEventXmlDashboard.css';
import '../syslog/SyslogDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues };
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const periods = [['all', 'Todo'], ['lastHour', '1 h'], ['lastSixHours', '6 h'], ['lastDay', '24 h']] as const;
const phases = { requestMs: 'Recepción TR', queueMs: 'Cola Tw', connectMs: 'Conexión Tc', responseMs: 'Respuesta Tr', activeMs: 'Tiempo activo Ta' };

function ms(value: number | null) { return value === null ? 'Sin dato' : nf.format(value) + ' ms'; }

function HaproxyTimeline({ temporal }: { temporal: LogTimeData }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all');
  const { buckets, stepMs } = temporal[period];
  const peak = Math.max(1, ...buckets.map(b => b.counts.other + b.counts.warn + b.counts.error));
  return <section className="ll-dash-panel ll-win-timeline">
    <div className="ll-dash-panel-heading"><div><h2>Actividad HTTP</h2><p>Hora del servidor (sin zona horaria)</p></div>
      <div className="ll-win-periods" aria-label="Intervalo temporal">{periods.map(([id, label]) =>
        <button key={id} type="button" aria-pressed={id === period} onClick={() => setPeriod(id)}>{label}</button>)}</div></div>
    {buckets.length ? <>
      <div className="ll-win-legend"><span>Otros</span><span>HTTP 4xx</span><span>HTTP 5xx</span><small>{nf.format(stepMs / 1000)} s por tramo</small></div>
      <div className="ll-win-chart" aria-hidden="true">{buckets.map(b => <div key={b.time} className="ll-win-column"
        title={dt.format(b.time) + ': ' + b.counts.other + ' otros / ' + b.counts.warn + ' HTTP 4xx / ' + b.counts.error + ' HTTP 5xx'}>
        <i style={{ height: b.counts.other / peak * 100 + '%' }} /><i style={{ height: b.counts.warn / peak * 100 + '%' }} /><i style={{ height: b.counts.error / peak * 100 + '%' }} />
      </div>)}</div>
      <div className="ll-win-axis"><time>{dt.format(buckets[0].time)}</time><time>{dt.format(buckets[buckets.length - 1].time)}</time></div>
      <details className="ll-win-data"><summary>Ver datos del gráfico</summary><div><table><thead><tr><th>Hora del servidor</th><th>Otros</th><th>HTTP 4xx</th><th>HTTP 5xx</th></tr></thead>
        <tbody>{buckets.map(b => <tr key={b.time}><th scope="row">{dt.format(b.time)}</th><td>{nf.format(b.counts.other)}</td><td>{nf.format(b.counts.warn)}</td><td>{nf.format(b.counts.error)}</td></tr>)}</tbody></table></div></details>
    </> : <p className="ll-dash-empty">No hay peticiones en este intervalo.</p>}
  </section>;
}

function Ranking<T extends HaproxyGroup>({ title, groups, onOpen, omitted, detail }: {
  title: string; groups: T[]; omitted: number; onOpen(group: T, button: HTMLButtonElement): void;
  detail?: (group: T) => string;
}) {
  const peak = Math.max(1, ...groups.map(group => group.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-dash-panel-heading"><div><h2>{title}</h2><p>Hasta 12 grupos, ordenados por HTTP 5xx y volumen.</p></div></div>
    {groups.length ? <ol className="ll-syslog-ranking">{groups.map(group => <li key={group.name}>
      <button className="ll-syslog-row" type="button" onClick={event => onOpen(group, event.currentTarget)}>
        <span className="ll-syslog-row-main"><code>{group.name}</code><span className="ll-syslog-bar" aria-hidden="true"><span style={{ width: group.count / peak * 100 + '%' }} /></span>
          {detail && <small>{detail(group)}</small>}</span>
        <span className="ll-syslog-count"><strong>{nf.format(group.count)}</strong><small>{nf.format(group.client4xx)} HTTP 4xx / {nf.format(group.server5xx)} HTTP 5xx</small></span>
      </button></li>)}</ol> : <p className="ll-dash-muted">Sin registros.</p>}
    {omitted > 0 && <p className="ll-dash-muted">{nf.format(omitted)} registros no agrupados por límite de cardinalidad; incluidos en totales.</p>}
  </section>;
}

function serverDetail(group: HaproxyServerGroup) {
  return 'Cola servidor máx.: ' + nf.format(group.maxServerQueue) + ' · Cola backend máx.: ' + nf.format(group.maxBackendQueue) + ' · p95 Ta: ' + ms(group.p95MsUpperBound);
}

export function HaproxyHttpDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: HaproxyHttpSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{HAPROXY_HTTP_NAME}</h1>
      <p>Tráfico HTTP nativo, colas, tiempos de las fases y estado de terminación; sin convertir un resultado HTTP en una severidad del sistema.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>haproxy-http · {formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div></section>
    <section className="ll-dash-metrics ll-win-metrics" aria-label="Resumen HAProxy HTTP">
      <MetricCard label="Peticiones" value={summary.requests} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="HTTP 4xx" value={summary.client4xx} detail="Respuesta al cliente registrada" icon="warning" tone="orange" />
      <MetricCard label="HTTP 5xx" value={summary.server5xx} detail="Respuesta al cliente registrada" icon="error" tone="pink" />
      <MetricCard label="Con cola" value={summary.queued} detail="Tiempo de espera o colas registradas" icon="trend" tone="purple" />
    </section>
    <p className="ll-syslog-context">{nf.format(summary.retried)} con reintento · {nf.format(summary.noResponse)} sin respuesta HTTP · {nf.format(summary.partialActive)} tiempos activos parciales (+), excluidos de p95.</p>
    <div className="ll-syslog-overview">
      {result.temporal && <HaproxyTimeline temporal={result.temporal} />}
      <section className="ll-dash-panel ll-win-data">
        <h2>Tiempos por fase</h2><p>p95 aproximado (límite superior). -1 indica fase no medida, no cero.</p>
        <div><table><thead><tr><th>Fase</th><th>Muestras</th><th>p95</th><th>Máximo</th></tr></thead><tbody>
          {HAPROXY_PHASES.map(phase => <tr key={phase}><th scope="row">{phases[phase]}</th><td>{nf.format(summary.phases[phase].samples)}</td>
            <td>{ms(summary.phases[phase].p95MsUpperBound)}</td><td>{ms(summary.phases[phase].maxMs)}</td></tr>)}
        </tbody></table></div>
      </section>
      <section className="ll-dash-panel"><h2>Estados HTTP</h2><p>Estado exacto visto en el registro.</p>
        <ol className="ll-syslog-ranking">{Object.entries(summary.statuses).map(([status, count]) => <li key={status}>
          <button type="button" className="ll-syslog-row" onClick={event => setEditor({ trigger: event.currentTarget, filters: { haproxyStatus: status } })}>
            <code>{status === '0' ? '000 (sin respuesta)' : status}</code><strong>{nf.format(count)}</strong></button></li>)}</ol></section>
      <Ranking title="Frontends" groups={summary.frontends} omitted={summary.omitted.frontends} onOpen={(group, trigger) => setEditor({ trigger, filters: { haproxyFrontend: group.name } })} />
      <Ranking title="Backends" groups={summary.backends} omitted={summary.omitted.backends} onOpen={(group, trigger) => setEditor({ trigger, filters: { haproxyBackend: group.name } })} />
      <Ranking title="Servidores por backend" groups={summary.servers} omitted={summary.omitted.servers} detail={serverDetail}
        onOpen={(group, trigger) => setEditor({ trigger, filters: { haproxyBackend: group.backend, haproxyServer: group.server } })} />
      <Ranking title="Estados de terminación" groups={summary.terminations} omitted={summary.omitted.terminations} onOpen={(group, trigger) => setEditor({ trigger, filters: { haproxyTermination: group.name } })} />
      <section className="ll-dash-panel"><h2>Últimas respuestas 4xx/5xx</h2><p>Orden del archivo, acceso a línea exacta.</p>
        {summary.latestFailures.length ? <ol className="ll-syslog-ranking">{summary.latestFailures.map(failure => <li key={failure.line}>
          <button className="ll-syslog-row" type="button" onClick={event => setEditor({ line: failure.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{failure.status} · {failure.message}</code><small>{failure.backend}/{failure.server} · {failure.termination} · {failure.timestamp}</small></span>
            <span>Línea {nf.format(failure.line)}</span></button></li>)}</ol> : <p className="ll-dash-muted">Sin respuestas 4xx/5xx.</p>}</section>
    </div>
    </DashboardLayout>
    {editor && <LogExplorer file={file} formatId={result.format} format={HAPROXY_HTTP_NAME} problem={null} totalRecords={summary.requests}
      initialLine={editor.line} initialFilters={editor.filters}
      onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
