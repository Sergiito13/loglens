import { useState } from 'react';
import { APACHE_ERROR_FORMAT } from '../../../../core/logs/parsers/apacheError.parser';
import { APACHE_LEVELS, isApacheCritical, isApacheFailure, type ApacheErrorDashboardSummary } from '../../../../core/logs/analysis/apacheErrorDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './ApacheErrorDashboard.css';

type Target = { line?: number; filters?: EditorFilterValues; trigger: HTMLButtonElement };
type Open = (target: Target) => void;
const number = new Intl.NumberFormat('es-ES');
const percent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const share = (n: number, total: number) => total ? n / total : 0;
const hourLabel = (hour: number) => String(hour).padStart(2, '0') + ':00';

function Ranking({ id, title, caption, filter, ranking, total, onOpen }: {
  id: string;
  title: string;
  caption: string;
  filter: 'apacheCode' | 'module';
  ranking: ApacheErrorDashboardSummary['codes'];
  total: number;
  onOpen: Open;
}) {
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <div className="ll-apache-heading"><div><h2 id={id}>{title}</h2><p>{caption}</p></div><span>TOP 10</span></div>
    {ranking.groups.length ? <ol className="ll-apache-list">{ranking.groups.map(({ name, count }) => <li key={name}>
      <button type="button" className="ll-apache-rank" onClick={event => onOpen({ filters: { severity: 'failure', [filter]: name }, trigger: event.currentTarget })}>
        <span><b>{name}</b><span className="ll-apache-track" aria-hidden="true"><i style={{ width: share(count, total) * 100 + '%' }} /></span></span>
        <span className="ll-apache-count"><strong>{number.format(count)}</strong><small>{percent.format(share(count, total))}</small></span>
      </button>
    </li>)}</ol> : <p className="ll-dash-empty">No hay errores para este desglose.</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">Desglose parcial: {number.format(ranking.omittedEvents)} errores superaron el límite de grupos. Los totales no cambian.</p>}
  </section>;
}

function IncidentHours({ summary, open }: { summary: ApacheErrorDashboardSummary; open: Open }) {
  const max = Math.max(...summary.failureHours, 1);
  const peak = summary.failureHours.indexOf(max);
  return <section className="ll-dash-panel ll-apache-hours">
    <div className="ll-apache-heading"><div><h2>Concentración de fallos por hora</h2><p>Hora local registrada por Apache, agrupada entre todos los días del archivo.</p></div><span>SIN ZONA HORARIA</span></div>
    {summary.failures > 0 ? <><div className="ll-apache-peak"><span>Hora con más errores</span><strong>{hourLabel(peak)} <small>· {number.format(max)} errores</small></strong></div>
      <div className="ll-apache-chart" aria-label="Distribución horaria de errores">{summary.failureHours.map((count, hour) =>
        <button type="button" key={hour} disabled={!count} className={hour === peak ? 'll-apache-hour ll-apache-hour--peak' : 'll-apache-hour'}
          aria-label={hourLabel(hour) + ', ' + count + ' errores'} title={hourLabel(hour) + ' · ' + count + ' errores'}
          onClick={event => open({ filters: { severity: 'failure', serverHour: String(hour) }, trigger: event.currentTarget })}>
          <span className="ll-apache-hour-column"><i style={{ height: Math.max(2, count / max * 100) + '%' }} /></span>
          <small>{hour % 3 === 0 ? String(hour).padStart(2, '0') : ''}</small>
        </button>)}</div></> : <p className="ll-dash-empty">No se registraron fallos en el archivo.</p>}
  </section>;
}

function Severity({ summary, total, open }: { summary: ApacheErrorDashboardSummary; total: number; open: Open }) {
  const active = APACHE_LEVELS.filter(level => summary.levels[level]);
  return <section className="ll-dash-panel">
    <div className="ll-apache-heading"><div><h2>Gravedad de eventos</h2><p>Niveles originales del servidor.</p></div><span>APACHE</span></div>
    {active.length ? <ol className="ll-apache-list">{active.map(level => {
      const count = summary.levels[level] ?? 0;
      const tone = isApacheCritical(level) ? 'critical' : isApacheFailure(level) ? 'error' : level === 'warn' ? 'warn' : 'info';
      return <li key={level}><button type="button" className={'ll-apache-rank ll-apache-' + tone}
        onClick={event => open({ filters: { level }, trigger: event.currentTarget })}>
        <span><b>{level}</b><span className="ll-apache-track"><i style={{ width: share(count, total) * 100 + '%' }} /></span></span>
        <span className="ll-apache-count"><strong>{number.format(count)}</strong><small>{percent.format(share(count, total))}</small></span>
      </button></li>;
    })}</ol> : <p className="ll-dash-empty">No hay registros válidos.</p>}
  </section>;
}

export function ApacheErrorDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: ApacheErrorDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const metrics = [
    { label: 'Eventos', value: result.parsedLines, detail: 'Registros válidos', icon: 'file', tone: 'violet', filters: { severity: 'recognized' } },
    { label: 'Errores', value: summary.failures, detail: 'Incluye críticos', icon: 'error', tone: 'pink', filters: { severity: 'failure' } },
    { label: 'Críticos', value: summary.critical, detail: 'crit · alert · emerg', icon: 'critical', tone: 'purple', filters: { severity: 'critical' } },
    { label: 'Avisos', value: summary.warnings, detail: 'Nivel warn', icon: 'warning', tone: 'orange', filters: { level: 'warn' } },
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>Apache Error Log</h1><p>Localiza los módulos afectados, códigos de diagnóstico y franjas con mayor concentración de fallos.</p></div>
      <div className="ll-dash-file ll-apache-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{number.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Apache">
      {metrics.map(({ filters, ...metric }) => <div className="ll-apache-metric" key={metric.label}>
        <MetricCard {...metric} percentage={metric.label === 'Eventos' ? undefined : share(metric.value, result.parsedLines) * 100} />
        <button type="button" className="ll-apache-metric-action" disabled={!metric.value} aria-label={'Ver ' + metric.label + ' en el editor'}
          onClick={event => setEditor({ filters: filters as EditorFilterValues, trigger: event.currentTarget })} />
      </div>)}
    </section>
    <div className="ll-apache-panels">
      <IncidentHours summary={summary} open={setEditor} />
      <Severity summary={summary} total={result.parsedLines} open={setEditor} />
      <Ranking id="apache-modules" title="Errores por módulo" caption="Componentes que concentran los fallos." filter="module" total={summary.failures} ranking={summary.modules} onOpen={setEditor} />
      <Ranking id="apache-codes" title="Errores por código AH" caption="Identificadores de diagnóstico de Apache." filter="apacheCode" total={summary.failures} ranking={summary.codes} onOpen={setEditor} />
      <section className="ll-dash-panel ll-apache-recent" aria-labelledby="apache-recent">
        <div className="ll-apache-heading"><div><h2 id="apache-recent">Últimos errores del archivo</h2><p>Registros originales en orden inverso de aparición.</p></div><span>ÚLTIMOS 10</span></div>
        {summary.recent.length ? <ol className="ll-apache-list">{summary.recent.map(({ line, level, message, module, code }) => <li key={line}>
          <button type="button" className="ll-apache-recent-row" onClick={event => setEditor({ line, trigger: event.currentTarget })} aria-label={'Abrir error en línea ' + number.format(line)}>
            <span className={'ll-apache-level ' + (isApacheCritical(level) ? 'll-apache-critical' : 'll-apache-error')}>{level}</span>
            <span>{message}<small>{module}{code ? ' · ' + code : ''}</small></span><strong>Línea {number.format(line)} ↗</strong>
          </button>
        </li>)}</ol> : <p className="ll-dash-empty">No hay errores en este archivo.</p>}
      </section>
    </div>
  </DashboardLayout>
    {editor && <LogExplorer file={file} formatId={APACHE_ERROR_FORMAT} format="Apache Error Log" problem={null}
      totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line} onBack={() => {
        setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
      }} />}
  </>;
}
