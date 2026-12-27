import { useMemo, useState } from 'react';
import { nextcloudGroupKey } from '../../../../core/editor/adapters/nextcloud.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createNextcloudErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { NextcloudIncidents } from './NextcloudIncidents';
import './NextcloudDashboard.css';
import type { NextcloudSummary, NextcloudBreakdown } from '../../../../core/logs/analysis/nextcloudSummary';
import { NEXTCLOUD_NAME } from '../../../../core/logs/parsers/nextcloudSyntax';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';

const number = new Intl.NumberFormat('es-ES');
type Target = { trigger: HTMLButtonElement; filters?: EditorFilterValues; line?: number; range?: TableTimeRange };
type Props = DashboardProps & { summary: NextcloudSummary };

function Ranking({ title, description, rows, filter, omitted = 0, open }: {
  title: string; description: string; rows: NextcloudBreakdown[]; filter: 'level' | 'app' | 'reqId'; omitted?: number;
  open: (filters: EditorFilterValues, trigger: HTMLButtonElement, line?: number) => void;
}) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <h2>{title}</h2><p className="ll-nc-sub">{description}</p>
    {rows.length ? <ul className="ll-nc-list">{rows.map(row => <li className="ll-nc-group" key={row.name}>
      <button type="button" className="ll-nc-row" onClick={event => open({ [filter]: row.name }, event.currentTarget, row.firstLine)}>
        <span><code>{row.name}</code><span className="ll-nc-track" aria-hidden="true">
          <i className="ll-nc-error" style={{ width: row.errors / max * 100 + '%' }} />
          <i className="ll-nc-warning" style={{ width: row.warnings / max * 100 + '%' }} />
          <i className="ll-nc-other" style={{ width: (row.count - row.errors - row.warnings) / max * 100 + '%' }} />
        </span></span><strong>{number.format(row.count)} &gt;</strong>
      </button>
      {filter !== 'level' && <><button type="button" className="ll-nc-pill ll-nc-error-pill" disabled={!row.errors}
        aria-label={'Ver errores de ' + row.name} onClick={event => open({ [filter]: row.name, level: '@nextcloud-errors' }, event.currentTarget)}>{number.format(row.errors)}</button>
        <button type="button" className="ll-nc-pill ll-nc-warning-pill" disabled={!row.warnings}
        aria-label={'Ver avisos de ' + row.name} onClick={event => open({ [filter]: row.name, level: 'WARNING' }, event.currentTarget)}>{number.format(row.warnings)}</button></>}
    </li>)}</ul> : <p className="ll-dash-muted">Sin registros para este desglose.</p>}
    {!!omitted && <p className="ll-dash-note">{number.format(omitted)} registros fuera del desglose limitado; incluidos en totales.</p>}
    <p className="ll-nc-legend"><i className="ll-nc-error" />Error / fatal <i className="ll-nc-warning" />Aviso <i className="ll-nc-other" />Info / debug</p>
  </section>;
}
export function NextcloudDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<Target | null>(null);
  const filterChoices = useMemo(() => ({
    incident: summary.groups.map(({ app, exception }) => ({
      value: nextcloudGroupKey(app, exception), label: (app ?? 'Sin app') + ' · ' + exception,
    })),
  }), [summary.groups]);
  const open = (filters: EditorFilterValues, trigger: HTMLButtonElement, line?: number) => setEditor({ filters, trigger, line });
  const metrics = [
    { label: 'Eventos', value: summary.events, detail: 'Registros válidos del archivo', icon: 'file', tone: 'violet', filters: { nextcloudRecord: 'valid' } },
    { label: 'Avisos', value: summary.warnings, detail: 'Nivel WARNING (2)', icon: 'warning', tone: 'orange', filters: { level: 'WARNING' } },
    { label: 'Errores', value: summary.errors, detail: 'ERROR (3) y FATAL (4)', icon: 'error', tone: 'pink', filters: { level: '@nextcloud-errors' } },
    { label: 'Apps afectadas', value: summary.unlistedAppEvents ? summary.affectedApps + '+' : summary.affectedApps,
      detail: 'Con avisos o errores registrados', icon: 'trend', tone: 'purple', filters: { nextcloudRecord: 'affected-app' } },
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={
      <button type="button" className="ll-dash-new" onClick={e => setEditor({ trigger: e.currentTarget })}>Abrir en el editor</button>
    } />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
        <h1>{NEXTCLOUD_NAME}</h1>
        <p>Diagnóstico de aplicaciones, sincronización y peticiones del servidor.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>JSON nativo · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{number.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics ll-nextcloud-metrics" aria-label="Resumen de Nextcloud">
      {metrics.map(({ filters, ...metric }) => <div className="ll-nc-metric" key={metric.label}>
        <MetricCard {...metric} /><button type="button" className="ll-nc-action" disabled={!metric.value}
          aria-label={'Ver ' + metric.label} onClick={event => open(filters as EditorFilterValues, event.currentTarget)} />
      </div>)}
    </section>
    {summary.undated > 0 && <p className="ll-dash-muted">
      {number.format(summary.undated)} eventos sin fecha con zona verificable; cuentan en el resumen, no en la gráfica.
    </p>}
    <div className="ll-nextcloud-overview">
      <div className="ll-nc-wide"><NginxErrorTimeline kind="nextcloud" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createNextcloudErrorPeakRange(peak.start, peak.end), trigger })} /></div>
      <Ranking title="Niveles nativos" description="Prioridad declarada por Nextcloud (0–4); no se infiere gravedad por el mensaje."
        rows={summary.levels} filter="level" open={open} />
      <Ranking title="Aplicaciones" description="Registros por app, ordenados por errores, avisos y volumen. No equivale al estado de salud actual."
        rows={summary.apps} filter="app" omitted={summary.omittedApps} open={open} />
      <NextcloudIncidents summary={summary} open={(incident, line, trigger) => setEditor({ filters: { incident }, line, trigger })} />
      <Ranking title="Peticiones con incidencias" description="Correlación por reqId exacto; incluye los eventos informativos del mismo ID, no demuestra causa ni duración."
        rows={summary.requests} filter="reqId" omitted={summary.omittedRequestEvents} open={open} />
      <section className="ll-dash-panel" aria-label="Últimos errores"><h2>Últimos errores</h2>
        <p className="ll-nc-sub">Hasta seis registros con fecha UTC válida. Abre la línea física original; el resumen no muestra mensajes privados.</p>
        {summary.latestErrors.length ? <ol className="ll-nc-list">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-nc-row ll-nc-event" onClick={event => setEditor({ trigger: event.currentTarget, line: error.line })}>
            <b className="ll-nc-error-badge">{error.level}</b><span><code>{error.exception ?? 'Sin clase de excepción'}</code>
              <small>{error.app ?? 'Sin app'} · {error.timestamp}</small></span><strong>Línea {number.format(error.line)} &gt;</strong>
          </button></li>)}</ol> : <p className="ll-dash-muted">Sin errores con fecha UTC verificable.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Contexto incompleto"><h2>Contexto incompleto</h2>
        <p className="ll-nc-sub">Los valores ausentes no se imputan. Los eventos siguen contando por nivel.</p>
        <button type="button" className="ll-nc-row" disabled={!summary.missingApps}
          onClick={event => open({ nextcloudRecord: 'missing-app' }, event.currentTarget)}><code>Sin aplicación identificada</code><strong>{number.format(summary.missingApps)} &gt;</strong></button>
        <button type="button" className="ll-nc-row" disabled={!summary.missingRequests}
          onClick={event => open({ nextcloudRecord: 'missing-request' }, event.currentTarget)}><code>Sin ID de petición</code><strong>{number.format(summary.missingRequests)} &gt;</strong></button>
      </section>
    </div>
  </DashboardLayout>
  {editor && (
    <LogExplorer file={file} formatId={result.format} format={NEXTCLOUD_NAME} problem={null} totalRecords={summary.events}
      initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range} filterChoices={filterChoices}
      onBack={() => {
        setEditor(null);
        requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
      }} />
  )}
  </>;
}
