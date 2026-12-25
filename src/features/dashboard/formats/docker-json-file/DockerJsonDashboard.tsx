import { useState } from 'react';
import { DOCKER_JSON_NAME } from '../../../../core/logs/parsers/dockerJson.parser';
import type { DockerJsonSummary } from '../../../../core/logs/analysis/dockerJsonSummary';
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
const periods = [['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h']] as const;

export function ContainerStreamTimeline({ temporal }: { temporal: DockerJsonSummary['temporal'] }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all');
  const { buckets, stepMs } = temporal[period];
  const peak = Math.max(1,...buckets.map(b => b.stdout + b.stderr));
  return <section className="ll-dash-panel ll-win-timeline">
    <div className="ll-dash-panel-heading"><div><h2>Actividad por flujo</h2><p>Registros de salida · UTC</p></div>
      <div className="ll-win-periods" aria-label="Intervalo temporal">{periods.map(([id,label]) =>
        <button key={id} type="button" aria-pressed={id===period} onClick={() => setPeriod(id)}>{label}</button>)}</div>
    </div>
    {buckets.length ? <>
      <div className="ll-win-legend"><span>stdout</span><span>stderr</span><small>{nf.format(stepMs/1000)} s por tramo</small></div>
      <div className="ll-win-chart" aria-hidden="true">{buckets.map(b => <div key={b.time} className="ll-win-column" title={dt.format(b.time) + ': ' + b.stdout + ' stdout / ' + b.stderr + ' stderr'}>
        <i style={{ height: b.stdout / peak * 100 + '%' }} /><i style={{ height: b.stderr / peak * 100 + '%' }} />
      </div>)}</div>
      <div className="ll-win-axis"><time>{dt.format(buckets[0].time)}</time><time>{dt.format(buckets[buckets.length-1].time)}</time></div>
      <details className="ll-win-data"><summary>Ver datos del gráfico</summary><div><table><thead><tr><th>Tramo UTC</th><th>stdout</th><th>stderr</th></tr></thead>
        <tbody>{buckets.map(b => <tr key={b.time}><th scope="row">{dt.format(b.time)}</th><td>{nf.format(b.stdout)}</td><td>{nf.format(b.stderr)}</td></tr>)}</tbody></table></div></details>
    </> : <p className="ll-dash-empty">No hay registros en este intervalo.</p>}
  </section>;
}

export function DockerJsonDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: DockerJsonSummary }) {
  const [editor,setEditor] = useState<Target|null>(null);
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{DOCKER_JSON_NAME}</h1>
      <p>Salida nativa del contenedor. stderr indica origen, no severidad.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>json-file · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics ll-win-metrics" aria-label="Resumen Docker JSON File">
      <MetricCard label="Registros" value={summary.records} detail="Objetos JSON válidos" icon="file" tone="violet" />
      <MetricCard label="stdout" value={summary.stdout} detail="Salida estándar" icon="trend" tone="purple" />
      <MetricCard label="stderr" value={summary.stderr} detail="No implica un error" icon="file" tone="orange" />
      <MetricCard label="Multilínea" value={summary.multiline} detail="Mensajes con saltos internos" icon="file" tone="violet" />
    </section>
    <p className="ll-dash-muted">{nf.format(summary.unterminated)} registros sin salto de línea final; se conservan sin unir fragmentos.</p>
    <div className="ll-syslog-overview">
      <ContainerStreamTimeline temporal={summary.temporal} />
      <section className="ll-dash-panel"><div className="ll-dash-panel-heading"><div><h2>Flujos</h2><p>Filtrar por origen del registro.</p></div></div>
        <ol className="ll-syslog-ranking">{(['stdout','stderr'] as const).map(stream => <li key={stream}>
          <button type="button" className="ll-syslog-row" onClick={event => setEditor({trigger:event.currentTarget,filters:{stream}})}>
            <code>{stream}</code><strong>{nf.format(summary[stream])}</strong>
          </button></li>)}</ol>
      </section>
      <section className="ll-dash-panel" aria-label="Últimos registros"><div className="ll-dash-panel-heading"><div><h2>Últimos registros</h2><p>Por orden de archivo; abrir línea original.</p></div></div>
        <ol className="ll-syslog-ranking">{summary.recent.map(record => <li key={record.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({trigger:event.currentTarget,line:record.line})}>
          <span className="ll-syslog-row-main"><code>{record.stream} · {record.message}</code><small>{record.timestamp}</small></span><span>Línea {nf.format(record.line)}</span>
        </button></li>)}</ol>
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={DOCKER_JSON_NAME} problem={null} totalRecords={summary.records}
    initialLine={editor.line} initialFilters={editor.filters}
    onBack={() => {setEditor(null);requestAnimationFrame(() => editor.trigger.focus({preventScroll:true}));}} />}
  </>;
}
