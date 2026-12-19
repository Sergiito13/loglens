import { useMemo, useState } from 'react';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { HTTP_ACCESS_METHODS } from '../../../../core/logs/parsers/httpAccess.parser';
import { HTTP_STATUS_FAMILIES } from '../../../../core/logs/analysis/httpAccessOverview';
import type { HttpAccessSummary } from '../../../../core/logs/analysis/httpAccessSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { DashboardProps } from '../../types';
import { HttpAccessActivityPanel } from './components/HttpAccessActivityPanel';
import { HttpAccessMetrics } from './components/HttpAccessMetrics';
import { HttpAccessNotFound, HttpAccessServerRoutes, type OpenHttpRoute } from './components/HttpAccessRankings';
import { HttpAccessStatusPanel } from './components/HttpAccessStatusPanel';
import { httpDate, httpNumber } from './httpAccessPresentation';
import './HttpAccessDashboard.css';

type Props = DashboardProps & { summary: HttpAccessSummary };
type EditorTarget = { line?: number; filters?: EditorFilterValues; trigger: HTMLButtonElement };

export function HttpAccessDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const { statusCounts, statusFamilies, overview, variants, firstTime, lastTime } = summary;
  const detectedVariant = variants.common && variants.combined ? 'Common + Combined' : variants.combined ? 'Combined' : 'Common';
  const filterOptions = useMemo(() => ({
    status: new Set<string>([...HTTP_STATUS_FAMILIES, ...Object.keys(statusCounts)]),
  }), [statusCounts]);
  const filterChoices = useMemo(() => {
    const rows = [overview.serverRoutes, overview.notFoundRoutes].flatMap((ranking) => ranking.kind === 'exact' ? ranking.rows : []);
    const methods = new Set<string>([...HTTP_ACCESS_METHODS, ...rows.map((row) => row.method)]);
    return { method: [...methods].map((method) => ({ value: method, label: method })) };
  }, [overview.serverRoutes, overview.notFoundRoutes]);
  const openRoute: OpenHttpRoute = (route, status, trigger) =>
    setEditor({ filters: { method: route.method, path: route.path, status }, trigger });

  return (
    <>
      <DashboardLayout>
        <DashboardHeader onNewFile={onNewFile} actions={
          <button type="button" className="ll-dash-new" onClick={(event) => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>
        } />
        <section className="ll-dash-intro">
          <div>
            <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
            <h1>HTTP Access</h1>
            <p>Diagnóstico de tráfico, estados HTTP y rutas con errores.</p>
          </div>
          <div className="ll-dash-file ll-http-file">
            <strong>{file.name}</strong>
            <span>{detectedVariant} · {formatFileSize(file.size)}</span>
            {firstTime !== null && lastTime !== null &&
              <span>{httpDate.formatRange(firstTime, lastTime)} UTC</span>}
            {result.invalidLines > 0 && <span>{httpNumber.format(result.invalidLines)} líneas sin interpretar</span>}
          </div>
        </section>

        <HttpAccessMetrics summary={summary} />

        <div className="ll-http-overview">
          <HttpAccessActivityPanel activity={overview.activity} onOpenPeak={(line, trigger) => setEditor({ line, trigger })} />
          <HttpAccessStatusPanel counts={statusFamilies} requests={summary.requests}
            onOpen={(status, trigger) => setEditor({ filters: { status }, trigger })} />
          <HttpAccessServerRoutes ranking={overview.serverRoutes} total={statusFamilies['5xx']} onOpen={openRoute} />
          <HttpAccessNotFound overview={overview} combined={variants.combined > 0} total={statusCounts[404] ?? 0} onOpen={openRoute} />
        </div>
      </DashboardLayout>
      {editor && (
        <LogExplorer file={file} formatId={result.format} format="HTTP Access" problem={null}
          initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.requests}
          filterOptions={filterOptions} filterChoices={filterChoices}
          onBack={() => {
            setEditor(null);
            requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
          }} />
      )}
    </>
  );
}
