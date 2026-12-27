import { useState } from 'react';
import { JOOMLA_NAME, JOOMLA_LEVELS, isJoomlaError } from '../../../../core/logs/parsers/joomlaSyntax';
import type { JoomlaGroup, JoomlaSummary } from '../../../../core/logs/analysis/joomlaSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { buildJoomlaIncidentBuckets } from './joomlaDashboardModel';
import './JoomlaDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues; windowLabel?: string };
type Open = (filters: EditorFilterValues, trigger: HTMLButtonElement, line?: number) => void;
const nf = new Intl.NumberFormat('es-ES');
const dt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const periods = [['all','Todo'],['lastHour','1 h'],['lastSixHours','6 h'],['lastDay','24 h'],['lastWeek','7 días']] as const;

function Ranking({ title, description, groups, filter, omitted = 0, open }: {
  title: string; description: string; groups: JoomlaGroup[]; filter: 'category' | 'level'; omitted?: number; open: Open;
}) {
  const max = Math.max(1, ...groups.map(group => group.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <h2>{title}</h2><p className="ll-jml-sub">{description}</p>
    {groups.length ? <ul className="ll-jml-list">{groups.map(group =>
      <li className="ll-jml-group" key={group.name}>
        <button type="button" className="ll-jml-row" onClick={event => open({ [filter]: group.name }, event.currentTarget, group.firstLine)}>
          <span><code>{group.name}</code><span className="ll-jml-track" aria-hidden="true">
            <i className="ll-jml-error" style={{ width: group.errors / max * 100 + '%' }} />
            <i className="ll-jml-warning" style={{ width: group.warnings / max * 100 + '%' }} />
            <i className="ll-jml-other" style={{ width: (group.count - group.errors - group.warnings) / max * 100 + '%' }} />
          </span></span><strong>{nf.format(group.count)} &gt;</strong>
        </button>
        {filter === 'category' && <><button type="button" className="ll-jml-pill ll-jml-error-pill" disabled={!group.errors} aria-label={'Ver errores de ' + group.name}
          onClick={event => open({ category: group.name, level: '@joomla-errors' }, event.currentTarget)}>{nf.format(group.errors)}</button>
          <button type="button" className="ll-jml-pill ll-jml-warning-pill" disabled={!group.warnings} aria-label={'Ver avisos de ' + group.name}
            onClick={event => open({ category: group.name, level: 'WARNING' }, event.currentTarget)}>{nf.format(group.warnings)}</button></>}
      </li>)}</ul> : <p className="ll-dash-empty">Sin datos registrados.</p>}
    {!!omitted && <p className="ll-dash-note">{nf.format(omitted)} registros fuera del límite; incluidos en totales.</p>}
  </section>;
}

export function JoomlaDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: JoomlaSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all');
  const open: Open = (filters, trigger, line) => setEditor({ filters, trigger, line });
  const metrics = [
    { label: 'Eventos', value: summary.events, detail: 'Registros válidos', icon: 'file', tone: 'violet', filters: { joomlaRecord: 'valid' } },
    { label: 'Avisos', value: summary.warnings, detail: 'Prioridad WARNING', icon: 'warning', tone: 'orange', filters: { level: 'WARNING' } },
    { label: 'Errores', value: summary.errors, detail: 'ERROR, CRITICAL, ALERT y EMERGENCY', icon: 'error', tone: 'pink', filters: { level: '@joomla-errors' } },
    { label: 'Otros', value: summary.events - summary.errors - summary.warnings, detail: 'NOTICE, INFO y DEBUG', icon: 'trend', tone: 'purple', filters: { joomlaRecord: 'other' } },
  ] as const;
  const graph = buildJoomlaIncidentBuckets(result.temporal?.[period]);
  const peak = Math.max(1, ...graph.map(bucket => bucket.errors + bucket.warnings));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{JOOMLA_NAME}</h1>
        <p>Diagnóstico de FormattedtextLogger: prioridades, categorías e incidencias de la aplicación.</p></div>
      <div className="ll-dash-file ll-jml-file"><strong>{file.name}</strong><span>FormattedtextLogger · {formatFileSize(file.size)}</span>
        <span>{nf.format(result.invalidLines)} {result.invalidLines === 1 ? 'línea' : 'líneas'} sin interpretar</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Joomla">
      {metrics.map(({ filters, ...metric }) => <div className="ll-jml-metric" key={metric.label}>
        <MetricCard {...metric} /><button type="button" className="ll-jml-action" disabled={!metric.value} aria-label={'Ver ' + metric.label}
          onClick={event => open(filters as EditorFilterValues, event.currentTarget)} />
      </div>)}
    </section>
    <div className="ll-jml-panels">
      <section className="ll-dash-panel ll-jml-wide" aria-label="Incidencias UTC">
        <div className="ll-jml-heading"><h2>Incidencias de la aplicación</h2><div className="ll-jml-periods">
          {periods.map(([id, label]) => <button type="button" key={id} aria-pressed={period === id} onClick={() => setPeriod(id)}>{label}</button>)}
        </div></div>
        <p className="ll-jml-sub">Errores y avisos explícitos en UTC. Pulsa un tramo para ver sus registros originales.</p>
        {graph.some(bucket => bucket.errors + bucket.warnings > 0) ? <>
          <div className="ll-jml-chart">{graph.map(bucket => {
            const label = dt.format(bucket.start) + ' - ' + dt.format(bucket.end) + ' UTC';
            const description = label + ': ' + bucket.errors + ' errores / ' + bucket.warnings + ' avisos';
            return <button type="button" className="ll-jml-column" disabled={!bucket.errors && !bucket.warnings} key={bucket.start}
              title={description} aria-label={description}
              onClick={event => setEditor({ trigger: event.currentTarget, filters: { joomlaRecord: 'incident', joomlaWindow: bucket.start + ':' + bucket.end }, windowLabel: label })}>
              <i className="ll-jml-error" style={{ height: bucket.errors / peak * 100 + '%' }} />
              <i className="ll-jml-warning" style={{ height: bucket.warnings / peak * 100 + '%' }} />
            </button>;
          })}</div>
          <div className="ll-jml-axis"><time>{dt.format(graph[0].start)}</time><span>{nf.format((graph[0].end - graph[0].start) / 1000)} s / tramo · UTC</span>
            <time>{dt.format(graph.at(-1)!.end)}</time></div>
          <p className="ll-jml-legend"><i className="ll-jml-error" />Errores <i className="ll-jml-warning" />Avisos</p>
        </> : <p className="ll-dash-empty">Sin incidencias en este periodo.</p>}
      </section>
      <Ranking title="Prioridades" description="Prioridad nativa. No se deduce gravedad buscando palabras en el mensaje." groups={[...summary.levels].sort((a, b) => JOOMLA_LEVELS.indexOf(a.name as typeof JOOMLA_LEVELS[number]) - JOOMLA_LEVELS.indexOf(b.name as typeof JOOMLA_LEVELS[number]))} filter="level" open={open} />
      <Ranking title="Categorías" description="Hasta 12 categorías ordenadas por errores y volumen. Los contadores de color abren errores o avisos exactos."
        groups={summary.categories} filter="category" omitted={summary.omittedCategories} open={open} />
      <section className="ll-dash-panel" aria-label="Mensajes de incidencia"><h2>Mensajes de incidencia</h2>
        <p className="ll-jml-sub">Hasta 12 combinaciones exactas de prioridad, categoría y mensaje. No se fusionan mensajes parecidos ni se infiere su causa.</p>
        {summary.incidents.length ? <ol className="ll-jml-list">{summary.incidents.map(incident =>
          <li key={incident.key}><button type="button" className="ll-jml-row ll-jml-event" onClick={event => open({ joomlaIncident: incident.key }, event.currentTarget, incident.firstLine)}>
            <b className={isJoomlaError(incident.level) ? 'll-jml-error-badge' : 'll-jml-warning-badge'}>{incident.level}</b>
            <span><code>{incident.message || '(mensaje vacío)'}</code><small>{incident.category ?? 'Sin categoría'} · Primera fecha {dt.format(Date.parse(incident.firstTime))} UTC · Última fecha {dt.format(Date.parse(incident.lastTime))} UTC</small></span>
            <strong>{nf.format(incident.count)} {incident.count === 1 ? 'evento' : 'eventos'} &gt;</strong>
          </button></li>)}</ol> : <p className="ll-dash-empty">No hay mensajes de incidencia registrados.</p>}
        {!!summary.omittedIncidents && <p className="ll-dash-note">{nf.format(summary.omittedIncidents)} incidencias no agrupadas por tamaño o cardinalidad. Ranking parcial; los totales no cambian.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Últimos errores"><h2>Últimos errores</h2><p className="ll-jml-sub">Orden UTC normalizado; abre la línea física original.</p>
        {summary.latestErrors.length ? <ol className="ll-jml-list">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-jml-row ll-jml-event" onClick={event => setEditor({ trigger: event.currentTarget, line: error.line })}>
            <b className="ll-jml-error-badge">{error.level}</b><span><code>{error.message}</code><small>{error.timestamp} · {error.category ?? 'Sin categoría'}</small></span>
            <strong>Línea {nf.format(error.line)} &gt;</strong>
          </button></li>)}</ol> : <p className="ll-dash-empty">No hay errores registrados.</p>}
      </section>
      <section className="ll-dash-panel ll-jml-wide" aria-label="Contexto del registro"><h2>Contexto del registro</h2>
        <p className="ll-jml-sub">La categoría identifica el ámbito registrado, no garantiza el componente causante ni su estado actual.</p>
        <button type="button" className="ll-jml-row" disabled={!summary.missingCategories} onClick={event => open({ joomlaRecord: 'missing-category' }, event.currentTarget)}>
          <code>Eventos sin categoría</code><strong>{nf.format(summary.missingCategories)} &gt;</strong></button>
        <p className="ll-jml-legend"><i className="ll-jml-error" />Errores <i className="ll-jml-warning" />Avisos <i className="ll-jml-other" />Otros</p>
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={JOOMLA_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters}
    filterChoices={{
      category: summary.categories.map(group => ({ value: group.name, label: group.name })),
      joomlaIncident: summary.incidents.map(incident => ({ value: incident.key, label: incident.level + ' · ' + (incident.category ?? 'Sin categoría') + ' · ' + incident.message.slice(0, 100) })),
      joomlaWindow: editor.filters?.joomlaWindow && editor.windowLabel ? [{ value: editor.filters.joomlaWindow, label: editor.windowLabel }] : [],
    }}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
