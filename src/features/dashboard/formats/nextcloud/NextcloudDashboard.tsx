import { useMemo, useState } from 'react';
import { nextcloudGroupKey } from '../../../../core/editor/adapters/nextcloud.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createNextcloudErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { NextcloudIncidents } from './NextcloudIncidents';
import './NextcloudDashboard.css';
import type { NextcloudSummary } from '../../../../core/logs/analysis/nextcloudSummary';
import { NEXTCLOUD_NAME } from '../../../../core/logs/parsers/nextcloudSyntax';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';

const number = new Intl.NumberFormat('es-ES');
type Target = { trigger: HTMLButtonElement; filters?: EditorFilterValues; line?: number; range?: TableTimeRange };
type Props = DashboardProps & { summary: NextcloudSummary };

export function NextcloudDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<Target | null>(null);
  const filterChoices = useMemo(() => ({
    incident: summary.groups.map(({ app, exception }) => ({
      value: nextcloudGroupKey(app, exception), label: (app ?? 'Sin app') + ' · ' + exception,
    })),
  }), [summary.groups]);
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
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel WARNING" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="Niveles ERROR y FATAL" icon="error" tone="pink" />
      <MetricCard label="Apps afectadas" value={summary.unlistedAppEvents ? summary.affectedApps + '+' : summary.affectedApps}
        detail="Con avisos o errores registrados" icon="trend" tone="purple" />
    </section>
    {summary.undated > 0 && <p className="ll-dash-muted">
      {number.format(summary.undated)} eventos sin fecha con zona verificable; cuentan en el resumen, no en la gráfica.
    </p>}
    <div className="ll-nextcloud-overview">
      <NginxErrorTimeline kind="nextcloud" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createNextcloudErrorPeakRange(peak.start, peak.end), trigger })} />
      <NextcloudIncidents summary={summary} open={(incident, line, trigger) => setEditor({ filters: { incident }, line, trigger })} />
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
