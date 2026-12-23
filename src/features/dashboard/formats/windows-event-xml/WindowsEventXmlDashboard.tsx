import { useEffect, useRef, useState } from 'react';
import { WINDOWS_EVENT_XML_NAME, WINDOWS_EVENT_XML_FORMAT } from '../../../../core/logs/parsers/windowsEventXmlSyntax';
import type { WindowsEventGroup, WindowsEventGroups, WindowsEventXmlSummary } from '../../../../core/logs/analysis/windowsEventXmlSummary';
import type { LogTimeData } from '../../../../core/logs/processing/types';
import { windowsXmlEditorFile } from '../../../../core/logs/processing/processWindowsEventXml';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './WindowsEventXmlDashboard.css';

type Target = { file: File; line?: number; trigger: HTMLButtonElement };
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const periods = [['all', 'Todo'], ['lastHour', '1 h'], ['lastSixHours', '6 h'], ['lastDay', '24 h']] as const;

function Timeline({ temporal }: { temporal?: LogTimeData }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all');
  const view = temporal?.[period];
  const buckets = view?.buckets ?? [];
  const total = (b: (typeof buckets)[number]) => b.counts.error + b.counts.critical + b.counts.warn + b.counts.other;
  const peak = Math.max(1, ...buckets.map(total));
  return <section className="ll-dash-panel ll-win-timeline">
    <div className="ll-dash-panel-heading"><div><h2>Actividad de eventos</h2><p>Eventos fechados por nivel · UTC</p></div>
      <div className="ll-win-periods" aria-label="Intervalo temporal">{periods.map(([id, label]) =>
        <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)}>{label}</button>)}</div>
    </div>
    {buckets.length ? <>
      <div className="ll-win-legend"><span>Otros</span><span>Avisos</span><span>Errores y críticos</span><small>{nf.format((view?.stepMs ?? 0) / 1000)} s por tramo</small></div>
      <div className="ll-win-chart" aria-hidden="true">{buckets.map(b => <div key={b.time} className="ll-win-column" title={dt.format(b.time) + ': ' + nf.format(total(b)) + ' eventos'}>
        <i style={{ height: b.counts.other / peak * 100 + '%' }} /><i style={{ height: b.counts.warn / peak * 100 + '%' }} />
        <i style={{ height: (b.counts.error + b.counts.critical) / peak * 100 + '%' }} />
      </div>)}</div>
      <div className="ll-win-axis"><time>{dt.format(buckets[0].time)}</time><time>{dt.format(buckets[buckets.length - 1].time)}</time></div>
      <details className="ll-win-data"><summary>Ver datos del gráfico</summary><div><table><thead><tr><th>Tramo UTC</th><th>Eventos</th><th>Avisos</th><th>Errores</th></tr></thead>
        <tbody>{buckets.map(b => <tr key={b.time}><th scope="row">{dt.format(b.time)}</th><td>{nf.format(total(b))}</td><td>{nf.format(b.counts.warn)}</td><td>{nf.format(b.counts.error + b.counts.critical)}</td></tr>)}</tbody>
      </table></div></details>
    </> : <p className="ll-dash-empty">No hay eventos con fecha en este intervalo.</p>}
  </section>;
}

function Ranking({ title, note, groups, onOpen, busy }: { title: string; note: string; groups: WindowsEventGroups; onOpen: (group: WindowsEventGroup, trigger: HTMLButtonElement) => void; busy: boolean }) {
  const max = Math.max(1, ...groups.groups.map(g => g.count));
  return <section className="ll-dash-panel">
    <div className="ll-dash-panel-heading"><div><h2>{title}</h2><p>{note}</p></div></div>
    {groups.groups.length ? <ol className="ll-win-ranking">{groups.groups.map(group => <li key={group.name}>
      <button type="button" disabled={busy} onClick={event => onOpen(group, event.currentTarget)} title={'Abrir primer evento, línea ' + group.firstLine}>
        <span><code>{group.name}</code><span className="ll-win-meter"><i style={{ width: group.count / max * 100 + '%' }} /></span><small>Primera aparición · línea {nf.format(group.firstLine)}</small></span>
        <span className="ll-win-totals"><strong>{nf.format(group.count)}</strong><small>{nf.format(group.errors)} errores</small></span>
      </button></li>)}</ol> : <p className="ll-dash-empty">No hay datos para agrupar.</p>}
    {groups.omitted > 0 && <p className="ll-dash-note">{nf.format(groups.omitted)} eventos fuera del límite de 500 grupos. Los totales son completos.</p>}
    {groups.unknown > 0 && <p className="ll-dash-note">{nf.format(groups.unknown)} eventos sin dato disponible.</p>}
  </section>;
}

export function WindowsEventXmlDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: WindowsEventXmlSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const prepared = useRef<File | null>(null);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  const open = async (trigger: HTMLButtonElement, line?: number) => {
    const id = ++request.current;
    setBusy(true); setError('');
    try {
      const converted = prepared.current ?? await windowsXmlEditorFile(file);
      if (request.current !== id) return;
      prepared.current = converted;
      setEditor({ file: converted, line, trigger });
    } catch { if (request.current === id) setError('No se pudo preparar el XML para abrirlo en el editor.'); }
    finally { if (request.current === id) setBusy(false); }
  };
  const openGroup = (group: WindowsEventGroup, trigger: HTMLButtonElement) => { void open(trigger, group.firstLine); };
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" disabled={busy} onClick={e => { void open(e.currentTarget); }}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{WINDOWS_EVENT_XML_NAME}</h1>
        <p>Eventos de Windows por proveedor, identificador y equipo. El análisis se realiza localmente.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>XML · {formatFileSize(file.size)}</span></div>
    </section>
    <section className="ll-dash-metrics ll-win-metrics" aria-label="Resumen de Windows Event Log">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.errors} detail="Nivel 1 crítico y 2 error" icon="error" tone="pink" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel 3 advertencia" icon="warning" tone="orange" />
      <MetricCard label="Equipos" value={summary.computers.omitted ? summary.computers.tracked + '+' : summary.computers.tracked} detail="Orígenes identificados" icon="trend" tone="purple" />
    </section>
    <div className="ll-win-context">
      {summary.invalidEvents > 0 && <span>{nf.format(summary.invalidEvents)} eventos omitidos por estructura inválida.</span>}
      {summary.undated > 0 && <span>{nf.format(summary.undated)} sin fecha válida; no aparecen en la gráfica.</span>}
      {summary.unknownLevel > 0 && <span>{nf.format(summary.unknownLevel)} con nivel personalizado o desconocido.</span>}
      <span>Nivel 0 (Log Always) no se considera un error.</span>
      {busy && <span role="status">Preparando editor…</span>}{error && <span role="alert">{error}</span>}
    </div>
    <Timeline temporal={result.temporal} />
    <div className="ll-win-rankings">
      <Ranking title="Proveedores" note="Proveedores con más errores entre los registrados." groups={summary.providers} onOpen={openGroup} busy={busy} />
      <Ranking title="Identificadores de evento" note="Event ID junto a su proveedor, no un ID global." groups={summary.eventIds} onOpen={openGroup} busy={busy} />
      <Ranking title="Equipos" note="Orígenes de los eventos." groups={summary.computers} onOpen={openGroup} busy={busy} />
      <Ranking title="Canales" note="Registros de Windows identificados." groups={summary.channels} onOpen={openGroup} busy={busy} />
      <Ranking title="Severidades" note="Nivel original del evento." groups={{ groups: summary.levels, tracked: summary.levels.length, omitted: 0, unknown: 0 }} onOpen={openGroup} busy={busy} />
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={editor.file} formatId={WINDOWS_EVENT_XML_FORMAT} format={WINDOWS_EVENT_XML_NAME}
    problem={null} totalRecords={summary.events} initialLine={editor.line}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
