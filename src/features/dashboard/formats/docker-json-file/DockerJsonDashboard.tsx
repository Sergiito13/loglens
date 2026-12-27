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

import { DockerActivity, type DockerTarget } from './DockerActivity';
import './DockerJsonDashboard.css';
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
  const [editor,setEditor] = useState<DockerTarget|null>(null);
  const share = (n: number) => summary.records ? n / summary.records : 0;
  const pct = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
  const metrics = [
    { label: 'Registros', value: summary.records, detail: 'Objetos JSON válidos', icon: 'file', tone: 'violet', filters: { stream: 'valid' } },
    { label: 'stdout', value: summary.stdout, detail: 'Salida estándar', icon: 'trend', tone: 'purple', filters: { stream: 'stdout' } },
    { label: 'stderr', value: summary.stderr, detail: 'Canal de diagnóstico, no gravedad', icon: 'file', tone: 'orange', filters: { stream: 'stderr' } },
    { label: 'Multilínea', value: summary.multiline, detail: 'Saltos internos en el mensaje', icon: 'file', tone: 'violet', filters: { shape: 'multiline' } },
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({trigger:event.currentTarget})}>Abrir en el editor</button>} />
    <section className="ll-dash-intro"><div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{DOCKER_JSON_NAME}</h1>
      <p>Identifica picos de salida del contenedor, inspecciona el canal de diagnóstico y distingue mensajes multilínea.</p></div>
      <div className="ll-dash-file ll-docker-file"><strong>{file.name}</strong><span>json-file · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div></section>
    <section className="ll-dash-metrics" aria-label="Resumen Docker JSON File">
      {metrics.map(({ filters, ...metric }) => <div className="ll-docker-metric" key={metric.label}><MetricCard {...metric} percentage={metric.label === 'Registros' ? undefined : share(metric.value) * 100} />
        <button type="button" className="ll-docker-metric-action" disabled={!metric.value} aria-label={'Ver ' + metric.label + ' en el editor'}
          onClick={event => setEditor({ trigger: event.currentTarget, filters: filters as EditorFilterValues })} /></div>)}
    </section>
    <div className="ll-docker-panels">
      <DockerActivity summary={summary} open={setEditor} />
      <section className="ll-dash-panel">
        <div className="ll-docker-heading"><div><h2>Distribución por flujo</h2><p>Origen declarado por el driver Docker.</p></div><span>JSON-FILE</span></div>
        <div className="ll-docker-sharebar" aria-hidden="true"><i className="ll-docker-stdout" style={{width:share(summary.stdout)*100+'%'}}/><i className="ll-docker-stderr" style={{width:share(summary.stderr)*100+'%'}}/></div>
        <ol className="ll-docker-list">{(['stdout','stderr'] as const).map(stream => <li key={stream}>
          <button type="button" className="ll-docker-flow" disabled={!summary[stream]} onClick={event => setEditor({trigger:event.currentTarget,filters:{stream}})}>
            <span><i className={'ll-docker-dot ll-docker-'+stream}/><code>{stream}</code></span><span><strong>{nf.format(summary[stream])}</strong><small>{pct.format(share(summary[stream]))}</small></span>
          </button></li>)}</ol>
        <p className="ll-dash-muted">stderr indica origen, no severidad. No identifica qué contenedor, nivel de aplicación ni un reinicio por sí solo.</p>
      </section>
      <section className="ll-dash-panel ll-docker-wide">
        <div className="ll-docker-heading"><div><h2>Integridad y forma de mensajes</h2><p>Sin unir registros ni interpretar el contenido como gravedad. Un registro puede pertenecer a ambas categorías.</p></div><span>ESTRUCTURA</span></div>
        <div className="ll-docker-shapes">{(['multiline','unterminated'] as const).map(shape => <div className="ll-docker-shape" key={shape}>
          <button type="button" className="ll-docker-shape-total" disabled={!summary[shape]} onClick={event => setEditor({trigger:event.currentTarget,filters:{shape}})}>
            <span>{shape === 'multiline' ? 'Multilínea' : 'Sin LF final'}</span><strong>{nf.format(summary[shape])}</strong></button>
          {(['stdout','stderr'] as const).map(stream => <button type="button" className="ll-docker-shape-row" key={stream} disabled={!summary.shapes[stream][shape]}
            onClick={event => setEditor({trigger:event.currentTarget,filters:{stream,shape}})}><span><i className={'ll-docker-dot ll-docker-'+stream}/>{stream}</span><strong>{nf.format(summary.shapes[stream][shape])}</strong></button>)}
        </div>)}</div>
        <p className="ll-dash-muted">La ausencia de LF final no prueba truncamiento ni error.</p>
      </section>
      <section className="ll-dash-panel ll-docker-wide">
        <div className="ll-docker-heading"><div><h2>Últimos mensajes de stderr</h2><p>Canal de diagnóstico; los originales conservan el contenido completo.</p></div><span>ÚLTIMOS 6</span></div>
        <DockerRecent rows={summary.recentStderr} open={setEditor} />
      </section>
      <section className="ll-dash-panel ll-docker-wide" aria-label="Últimos registros"><div className="ll-docker-heading"><div><h2>Últimos registros</h2><p>Por orden de archivo; abrir línea original.</p></div><span>ÚLTIMOS 10</span></div>
        <DockerRecent rows={summary.recent} open={setEditor} />
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={DOCKER_JSON_NAME} problem={null} totalRecords={summary.records}
    initialLine={editor.line} initialFilters={editor.filters} filterChoices={{ dockerWindow: editor.filters?.dockerWindow && editor.windowLabel ? [{value:editor.filters.dockerWindow,label:editor.windowLabel}] : [] }}
    onBack={() => {setEditor(null);requestAnimationFrame(() => editor.trigger.focus({preventScroll:true}));}} />}
  </>;
}

function DockerRecent({ rows, open }: { rows: DockerJsonSummary['recent']; open: (target: DockerTarget) => void }) {
  return rows.length ? <ol className="ll-docker-list">{rows.map(record => <li key={record.line}><button type="button" className="ll-docker-recent-row" onClick={event => open({trigger:event.currentTarget,line:record.line})}>
    <span className={'ll-docker-stream-badge ll-docker-label-'+record.stream}>{record.stream}</span><span><code>{record.message}</code><small>{record.timestamp}</small></span><strong>Línea {nf.format(record.line)} ↗</strong>
  </button></li>)}</ol> : <p className="ll-dash-empty">No hay registros para mostrar.</p>;
}
