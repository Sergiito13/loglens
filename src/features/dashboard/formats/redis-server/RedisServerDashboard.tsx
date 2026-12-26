import { useState } from 'react';
import { REDIS_SERVER_NAME, REDIS_ROLES } from '../../../../core/logs/parsers/redisServer.parser';
import type { RedisGroup, RedisServerSummary } from '../../../../core/logs/analysis/redisServerSummary';
import type { LogTimeData } from '../../../../core/logs/processing/types';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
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

export function RedisServerTimeline({ temporal }: { temporal: LogTimeData }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all');
  const { buckets, stepMs } = temporal[period];
  const peak = Math.max(1, ...buckets.map(b => b.counts.warn + b.counts.other));
  return <section className="ll-dash-panel ll-win-timeline">
    <div className="ll-dash-panel-heading"><div><h2>Actividad Redis</h2><p>Hora del servidor (sin zona horaria)</p></div>
      <div className="ll-win-periods" aria-label="Intervalo temporal">{periods.map(([id, label]) =>
        <button key={id} type="button" aria-pressed={id === period} onClick={() => setPeriod(id)}>{label}</button>)}</div>
    </div>
    {buckets.length ? <>
      <div className="ll-win-legend"><span>Otros niveles</span><span>WARNING</span><small>{nf.format(stepMs / 1000)} s por tramo</small></div>
      <div className="ll-win-chart" aria-hidden="true">{buckets.map(b => <div key={b.time} className="ll-win-column" title={dt.format(b.time) + ': ' + b.counts.other + ' otros / ' + b.counts.warn + ' avisos'}>
        <i style={{ height: b.counts.other / peak * 100 + '%' }} /><i style={{ height: b.counts.warn / peak * 100 + '%' }} />
      </div>)}</div>
      <div className="ll-win-axis"><time>{dt.format(buckets[0].time)}</time><time>{dt.format(buckets[buckets.length - 1].time)}</time></div>
      <details className="ll-win-data"><summary>Ver datos del gráfico</summary><div><table><thead><tr><th>Hora del servidor</th><th>Otros niveles</th><th>WARNING</th></tr></thead>
        <tbody>{buckets.map(b => <tr key={b.time}><th scope="row">{dt.format(b.time)}</th><td>{nf.format(b.counts.other)}</td><td>{nf.format(b.counts.warn)}</td></tr>)}</tbody></table></div></details>
    </> : <p className="ll-dash-empty">No hay registros en este intervalo.</p>}
  </section>;
}

function RedisRanking({ title, groups, onOpen, role = false, omitted = 0 }: {
  title: string; groups: RedisGroup[]; role?: boolean; omitted?: number;
  onOpen(group: RedisGroup, trigger: HTMLButtonElement): void;
}) {
  const max = Math.max(1, ...groups.map(group => group.count));
  function label(name: string) { return role ? name + ' · ' + REDIS_ROLES[name as keyof typeof REDIS_ROLES] : name; }
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-dash-panel-heading"><div><h2>{title}</h2><p>{role ? 'Rol registrado en cada línea.' : 'Hasta 12 PID de los grupos registrados.'}</p></div></div>
    {groups.length ? <ol className="ll-syslog-ranking">{groups.map(group => <li key={group.name}>
      <button type="button" className="ll-syslog-row" onClick={event => onOpen(group, event.currentTarget)}>
        <span className="ll-syslog-row-main"><code>{label(group.name)}</code><span className="ll-syslog-bar" aria-hidden="true"><span style={{ width: 100 * group.count / max + '%' }} /></span></span>
        <span className="ll-syslog-count"><strong>{nf.format(group.count)}</strong><small>{nf.format(group.warnings)} avisos</small></span>
      </button></li>)}</ol> : <p className="ll-dash-muted">Sin registros.</p>}
    {omitted > 0 && <p className="ll-dash-muted">{nf.format(omitted)} registros de PID no agrupados por límite de cardinalidad; incluidos en totales.</p>}
  </section>;
}

export function RedisServerDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: RedisServerSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{REDIS_SERVER_NAME}</h1>
      <p>Registro nativo del servidor. WARNING es un aviso, no una severidad de error independiente.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>redis-server · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics ll-win-metrics" aria-label="Resumen Redis Server">
      <MetricCard label="Registros" value={summary.events} detail="Líneas con prefijo nativo" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.levels.WARNING} detail="Marcador # (WARNING)" icon="warning" tone="orange" />
      <MetricCard label="Notice" value={summary.levels.NOTICE} detail="Marcador * (NOTICE)" icon="trend" tone="purple" />
      <MetricCard label="Debug / Verbose" value={summary.levels.DEBUG + summary.levels.VERBOSE} detail="Marcadores . y -" icon="file" tone="violet" />
    </section>
    <div className="ll-syslog-overview">
      {result.temporal && <RedisServerTimeline temporal={result.temporal} />}
      <RedisRanking title="Roles del servidor" role groups={summary.roles} onOpen={(group, trigger) => setEditor({ trigger, filters: { role: group.name } })} />
      <RedisRanking title="Procesos (PID)" groups={summary.processes} omitted={summary.omittedProcesses} onOpen={(group, trigger) => setEditor({ trigger, filters: { pid: group.name } })} />
      <section className="ll-dash-panel" aria-label="Niveles Redis"><div className="ll-dash-panel-heading"><div><h2>Niveles del registro</h2><p>Clasificación explícita, sin interpretar palabras del mensaje.</p></div></div>
        <ol className="ll-syslog-ranking">{Object.entries(summary.levels).map(([level, count]) => <li key={level}>
          <button type="button" className="ll-syslog-row" onClick={event => setEditor({ trigger: event.currentTarget, filters: { redisLevel: level } })}>
            <code>{level}</code><strong>{nf.format(count)}</strong></button></li>)}</ol>
      </section>
      <section className="ll-dash-panel" aria-label="Últimos avisos">
        <div className="ll-dash-panel-heading"><div><h2>Últimos avisos</h2><p>Por orden de archivo; abrir línea original.</p></div></div>
        {summary.latestWarnings.length ? <ol className="ll-syslog-ranking">{summary.latestWarnings.map(warning => <li key={warning.line}>
          <button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: warning.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{warning.pid}:{warning.role} · {warning.message}</code><small>{warning.timestamp}</small></span><span>Línea {nf.format(warning.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No aparecen avisos WARNING.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={REDIS_SERVER_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
