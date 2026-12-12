import { useState } from 'react';
import { CLOUDFLARE_HTTP_FORMAT, CLOUDFLARE_HTTP_NAME } from '../../../../core/logs/parsers/cloudflareHttp.parser';
import { cloudflareCacheOptionValue } from '../../../../core/editor/adapters/cloudflareHttp.adapter';
import type { CloudflareHttpSummary } from '../../../../core/logs/analysis/cloudflareHttpSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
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
  const [editor, setEditor] = useState<EditorFilterValues | null>(null);
  const model = cloudflareDashboardModel(summary);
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
        <h1>{CLOUDFLARE_HTTP_NAME}</h1>
        <p>Compara lo que recibió el visitante con lo que respondió el servidor de origen.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Explorar registros</button>
      </div>
    </section>

    <section className="ll-dash-panel" aria-labelledby="cf-file-title">
      <div className="ll-dash-panel-heading"><h2 id="cf-file-title">Resumen del archivo</h2></div>
      <dl className="ll-cf-stats">
        <div><dt>Solicitudes</dt><dd>{number.format(summary.requests)}</dd></div>
        <div><dt>5xx al visitante</dt><dd>{number.format(model.edge5xx)}</dd></div>
        <div><dt>5xx del origen</dt><dd>{number.format(model.origin5xx)}</dd></div>
        <div><dt>Líneas sin interpretar</dt><dd>{number.format(result.invalidLines)}</dd></div>
      </dl>
      <p className="ll-cf-range">Intervalo UTC: <FileTime value={summary.firstTimestamp} /> <span aria-hidden="true">→</span> <FileTime value={summary.lastTimestamp} /></p>
    </section>

    <section className="ll-dash-panel" aria-labelledby="cf-edge-errors-title">
      <div className="ll-dash-panel-heading"><div><h2 id="cf-edge-errors-title">Cuando el visitante recibió un 5xx</h2>
        <p>Respuesta registrada del origen en esas mismas solicitudes. Un código 0 no indica por sí solo un acierto de caché.</p></div></div>
      {model.edge5xx > 0 ? <>
        <div className="ll-cf-bar" aria-hidden="true">{model.edgeErrors.map(({ id, requests }, index) => requests > 0 &&
          <span key={id} style={{ flexGrow: requests, backgroundColor: errorColors[index] }} />)}</div>
        <div className="ll-cf-error-list"><RecordList rows={model.edgeErrors} total={model.edge5xx} onOpen={setEditor} showShare /></div>
      </> : <p className="ll-dash-empty">El archivo no contiene respuestas 5xx al visitante.</p>}
    </section>

    <div className="ll-cf-detail-grid">
      <section className="ll-dash-panel" aria-labelledby="cf-edge-title">
        <div className="ll-dash-panel-heading"><div><h2 id="cf-edge-title">HTTP al visitante</h2><p>Códigos de Cloudflare (Edge).</p></div></div>
        <RecordList rows={model.edge} total={summary.requests} onOpen={setEditor} />
      </section>
      <section className="ll-dash-panel" aria-labelledby="cf-origin-title">
        <div className="ll-dash-panel-heading"><div><h2 id="cf-origin-title">HTTP del origen</h2><p>El 0 es distinto de un campo sin dato.</p></div></div>
        <RecordList rows={model.origin} total={summary.requests} onOpen={setEditor} />
      </section>
      <section className="ll-dash-panel" aria-labelledby="cf-cache-title">
        <div className="ll-dash-panel-heading"><div><h2 id="cf-cache-title">Estado de caché</h2><p>Según lo que indica cada registro.</p></div></div>
        <RecordList rows={model.cache} total={summary.requests} onOpen={setEditor} />
        {summary.cacheOmittedStatus > 0 && <p className="ll-dash-note">El desglose de caché es parcial. El total incluye todos los registros válidos.</p>}
      </section>
    </div>

    {editor && <LogExplorer file={file} formatId={CLOUDFLARE_HTTP_FORMAT} format={CLOUDFLARE_HTTP_NAME}
      problem={null} totalRecords={summary.requests} onBack={() => setEditor(null)} backLabel="Volver a Cloudflare"
      initialFilters={editor} filterOptions={{ edgeStatus: statusChoices(summary.edgeStatuses), originStatus }}
      filterChoices={{ cacheStatus: cacheChoices }} />}
  </DashboardLayout>;
}
