import { useState } from 'react';
import { CLOUDFLARE_HTTP_FORMAT, CLOUDFLARE_HTTP_NAME } from '../../../../core/logs/parsers/cloudflareHttp.parser';
import { cloudflareCacheOptionValue } from '../../../../core/editor/adapters/cloudflareHttp.adapter';
import type { CloudflareHttpSummary } from '../../../../core/logs/analysis/cloudflareHttpSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { cloudflareDashboardModel, type BreakdownRow } from './cloudflareDashboardModel';
import './CloudflareHttpDashboard.css';

type Props = DashboardProps & { summary: CloudflareHttpSummary };
const number = new Intl.NumberFormat('es-ES');
const percent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const previewCount = 6;
const errorColors = ['#fa788a', '#b69bff', '#f3bd75', '#9daccb'] as const;

function statusChoices(rows: CloudflareHttpSummary['edgeStatuses']): Set<string> {
  const values = new Set<string>();
  for (const { status } of rows) {
    values.add(String(status));
    values.add(Math.floor(status / 100) + 'xx');
  }
  return values;
}

function RecordList({ rows, total, onOpen, showShare = false }: {
  rows: BreakdownRow[]; total: number; onOpen: (filters: EditorFilterValues) => void; showShare?: boolean;
}) {
  if (rows.length === 0) return <p className="ll-dash-empty">No hay registros en este desglose.</p>;
  const items = (list: BreakdownRow[]) => list.map(({ id, label, requests, filters }) => {
    const content = <><span>{label}</span><strong>{number.format(requests)}</strong>
      {showShare && <small>{requests > 0 && requests / total < .001 ? '<' + percent.format(.001) : percent.format(requests / total)}</small>}
      {filters && requests > 0 && <span aria-hidden="true">→</span>}</>;
    return <li key={id}>{filters && requests > 0
      ? <button type="button" className="ll-cf-row" aria-label={'Ver registros: ' + label + ' (' + number.format(requests) + ')'} onClick={() => onOpen(filters)}>{content}</button>
      : <div className="ll-cf-row">{content}</div>}</li>;
  });
  return <>
    <ul className="ll-cf-list">{items(rows.slice(0, previewCount))}</ul>
    {rows.length > previewCount && <details className="ll-cf-more"><summary>Ver {number.format(rows.length - previewCount)} más</summary>
      <ul className="ll-cf-list">{items(rows.slice(previewCount))}</ul>
    </details>}
  </>;
}

function FileTime({ value }: { value: string | null }) {
  return value ? <time dateTime={value}>{value.replace('T', ' ').replace(/(\.\d*?[1-9])0+Z$/u, '$1Z').replace(/\.0+Z$/u, 'Z').replace(/Z$/u, '')}</time> : <>Sin datos</>;
}

export function CloudflareHttpDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ filters?: EditorFilterValues; line?: number } | null>(null);
  const open = (filters: EditorFilterValues) => setEditor({ filters });
  const model = cloudflareDashboardModel(summary);
  const metrics = [
    { label: 'Solicitudes', value: summary.requests, detail: 'Registros válidos', icon: 'file', tone: 'violet', filters: { cfRecord: 'valid' } },
    { label: 'HTTP 4xx Edge', value: model.edge4xx, detail: 'Respuesta al visitante', icon: 'warning', tone: 'orange', filters: { edgeStatus: '4xx' } },
    { label: 'HTTP 5xx Edge', value: model.edge5xx, detail: 'Respuesta al visitante', icon: 'error', tone: 'pink', filters: { edgeStatus: '5xx' } },
    { label: 'HTTP 5xx origen', value: model.origin5xx, detail: 'Respuesta de origen', icon: 'critical', tone: 'purple', filters: { originStatus: '5xx' } },
  ] as const;
  const hostMax = Math.max(1, ...summary.hosts.map(h => h.requests));
  const originStatus = statusChoices(summary.originStatuses);
  if (summary.originStatuses.some(({ status }) => status < 500)) originStatus.add('other-http');
  if (summary.originZeroStatus) originStatus.add('0');
  if (summary.originMissingStatus) originStatus.add('missing');
  const cacheChoices = summary.cacheStatuses.map(({ status }) => ({ value: cloudflareCacheOptionValue(status), label: status }));
  if (summary.cacheMissingStatus) cacheChoices.push({ value: 'missing', label: 'Sin dato' });
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
        <h1>{CLOUDFLARE_HTTP_NAME}</h1>
        <p>Compara lo que recibió el visitante con lo que respondió el servidor de origen.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => open({})}>Explorar registros</button>
      </div>
    </section>

    <section className="ll-dash-metrics" aria-label="Resumen Cloudflare">
      {metrics.map(({ filters, ...metric }) => <div className="ll-cf-metric" key={metric.label}>
        <MetricCard {...metric} percentage={summary.requests && metric.label !== 'Solicitudes' ? metric.value / summary.requests * 100 : undefined}/>
        <button type="button" className="ll-cf-metric-action" disabled={!metric.value} aria-label={'Ver ' + metric.label} onClick={() => open(filters as EditorFilterValues)} />
      </div>)}
    </section>
    <section className="ll-dash-panel ll-cf-summary" aria-labelledby="cf-file-title">
      <div className="ll-dash-panel-heading"><h2 id="cf-file-title">Resumen del archivo</h2></div>
      <p className="ll-dash-note">{number.format(result.invalidLines)} líneas sin interpretar · {number.format(summary.originZeroStatus)} sin respuesta HTTP de origen · {number.format(summary.originMissingStatus)} sin dato del origen</p>
      <p className="ll-cf-range">Intervalo UTC: <FileTime value={summary.firstTimestamp} /> <span aria-hidden="true">→</span> <FileTime value={summary.lastTimestamp} /></p>
    </section>

    <section className="ll-dash-panel" aria-labelledby="cf-edge-errors-title">
      <div className="ll-dash-panel-heading"><div><h2 id="cf-edge-errors-title">Cuando el visitante recibió un 5xx</h2>
        <p>Respuesta registrada del origen en esas mismas solicitudes. Un código 0 no indica por sí solo un acierto de caché.</p></div></div>
      {model.edge5xx > 0 ? <>
        <div className="ll-cf-bar" aria-hidden="true">{model.edgeErrors.map(({ id, requests }, index) => requests > 0 &&
          <span key={id} style={{ flexGrow: requests, backgroundColor: errorColors[index] }} />)}</div>
        <div className="ll-cf-error-list"><RecordList rows={model.edgeErrors} total={model.edge5xx} onOpen={open} showShare /></div>
      </> : <p className="ll-dash-empty">El archivo no contiene respuestas 5xx al visitante.</p>}
    </section>

    <div className="ll-cf-detail-grid">
      <section className="ll-dash-panel" aria-labelledby="cf-edge-title">
        <div className="ll-dash-panel-heading"><div><h2 id="cf-edge-title">HTTP al visitante</h2><p>Códigos de Cloudflare (Edge).</p></div></div>
        <RecordList rows={model.edge} total={summary.requests} onOpen={open} />
      </section>
      <section className="ll-dash-panel" aria-labelledby="cf-origin-title">
        <div className="ll-dash-panel-heading"><div><h2 id="cf-origin-title">HTTP del origen</h2><p>El 0 es distinto de un campo sin dato.</p></div></div>
        <RecordList rows={model.origin} total={summary.requests} onOpen={open} />
      </section>
      <section className="ll-dash-panel" aria-labelledby="cf-cache-title">
        <div className="ll-dash-panel-heading"><div><h2 id="cf-cache-title">Estado de caché</h2><p>Según lo que indica cada registro.</p></div></div>
        <RecordList rows={model.cache} total={summary.requests} onOpen={open} />
        {summary.cacheOmittedStatus > 0 && <p className="ll-dash-note">El desglose de caché es parcial. El total incluye todos los registros válidos.</p>}
      </section>
    </div>

    <div className="ll-cf-diagnostics">
      <section className="ll-dash-panel" aria-label="Hosts afectados">
        <div className="ll-dash-panel-heading"><div><h2>Hosts afectados</h2><p>Ordenados por fallos Edge, origen y volumen. La barra representa solicitudes al visitante.</p></div></div>
        {summary.hosts.length ? <ul className="ll-cf-list">{summary.hosts.slice(0, 12).map(h => <li className="ll-cf-host" key={h.host}>
          <button type="button" className="ll-cf-row ll-cf-host-main" onClick={() => open({ cfHost: h.host })}><span><code>{h.host}</code><span className="ll-cf-track"><i className="ll-cf-red" style={{width: h.edge5xx / hostMax * 100 + '%'}}/><i className="ll-cf-orange" style={{width: h.client4xx / hostMax * 100 + '%'}}/><i className="ll-cf-purple" style={{width: (h.requests-h.edge5xx-h.client4xx) / hostMax * 100 + '%'}}/></span></span><strong>{number.format(h.requests)}</strong></button>
          <div className="ll-cf-host-flags">
            <button type="button" disabled={!h.edge5xx} onClick={() => open({cfHost:h.host,edgeStatus:'5xx'})}>Edge 5xx · {h.edge5xx}</button>
            <button type="button" disabled={!h.origin5xx} onClick={() => open({cfHost:h.host,originStatus:'5xx'})}>Origen 5xx · {h.origin5xx}</button>
            <button type="button" disabled={!h.client4xx} onClick={() => open({cfHost:h.host,edgeStatus:'4xx'})}>Edge 4xx · {h.client4xx}</button>
          </div></li>)}</ul> : <p className="ll-dash-empty">Sin hosts registrados.</p>}
        {summary.hosts.length > 12 && <p className="ll-dash-note">12 de {number.format(summary.hosts.length)} hosts desglosados.</p>}
        {summary.omittedHosts > 0 && <p className="ll-dash-note">{number.format(summary.omittedHosts)} solicitudes fuera del límite de hosts; incluidas en los totales.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Últimas incidencias">
        <div className="ll-dash-panel-heading"><div><h2>Últimas incidencias</h2><p>Edge 4xx/5xx u origen 5xx en orden del archivo. Ray ID para correlacionar el registro.</p></div></div>
        {summary.latestFailures.length ? <ul className="ll-cf-list">{summary.latestFailures.map(f => <li key={f.line}>
          <button type="button" className="ll-cf-row ll-cf-event" onClick={() => setEditor({line:f.line})}>
            <span><code>{f.host}{f.path}</code><small>Ray {f.rayId} · <FileTime value={f.timestamp}/></small><small>Edge {f.edge} · Origen {f.origin ?? 'Sin dato'}</small></span><strong>Línea {number.format(f.line)} ›</strong>
          </button></li>)}</ul> : <p className="ll-dash-empty">Sin incidencias HTTP.</p>}
      </section>
    </div>

    {editor && <LogExplorer file={file} formatId={CLOUDFLARE_HTTP_FORMAT} format={CLOUDFLARE_HTTP_NAME}
      problem={null} totalRecords={summary.requests} onBack={() => setEditor(null)} backLabel="Volver a Cloudflare"
      initialFilters={editor.filters} initialLine={editor.line} filterOptions={{ edgeStatus: statusChoices(summary.edgeStatuses), originStatus }}
      filterChoices={{ cacheStatus: cacheChoices, cfHost: summary.hosts.map(({host}) => ({value:host,label:host})) }} />}
  </DashboardLayout>;
}
