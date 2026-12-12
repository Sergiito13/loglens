import { useState } from 'react';
import { CLOUDFLARE_HTTP_FORMAT, CLOUDFLARE_HTTP_NAME } from '../../core/logs/parsers/cloudflareHttp.parser';
import type { CloudflareHttpSummary } from '../../core/logs/analysis/cloudflareHttpSummary';
import { LogExplorer } from '../explorer/LogExplorer';
import type { DashboardProps } from './types';

function statuses(rows: CloudflareHttpSummary['edgeStatuses']): Set<string> {
  const values = new Set<string>();
  for (const { status } of rows) {
    values.add(String(status));
    values.add(Math.floor(status / 100) + 'xx');
  }
  return values;
}

/** A way to open the editor before the dedicated dashboard is enabled. */
export function CloudflareEditorEntry({ file, summary, onNewFile }: Pick<DashboardProps, 'file' | 'onNewFile'> & { summary: CloudflareHttpSummary }) {
  const [open, setOpen] = useState(false);
  const originStatus = statuses(summary.originStatuses);
  if (summary.originZeroStatus) originStatus.add('0');
  if (summary.originMissingStatus) originStatus.add('missing');
  const cacheStatus = new Set(summary.cacheStatuses.map(({ status }) => status));
  cacheStatus.delete('missing');
  if (summary.cacheMissingStatus) cacheStatus.add('missing');
  return <main className="ll-dash-page">
    <div className="ll-dash-container">
      <h1>{CLOUDFLARE_HTTP_NAME}</h1>
      <p>{new Intl.NumberFormat('es-ES').format(summary.requests)} solicitudes analizadas.</p>
      <button className="ll-dash-new" type="button" onClick={() => setOpen(true)}>Explorar registros</button>{' '}
      <button className="ll-dash-new" type="button" onClick={onNewFile}>Importar otro archivo</button>
    </div>
    {open && <LogExplorer file={file} formatId={CLOUDFLARE_HTTP_FORMAT} format={CLOUDFLARE_HTTP_NAME}
      problem={null} totalRecords={summary.requests} onBack={() => setOpen(false)} backLabel="Volver al archivo"
      filterOptions={{ edgeStatus: statuses(summary.edgeStatuses), originStatus,
        ...(summary.cacheOmittedStatus === 0 ? { cacheStatus } : {}) }} />}
  </main>;
}
