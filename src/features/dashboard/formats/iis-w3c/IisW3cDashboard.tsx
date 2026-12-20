import { useMemo, useState } from 'react';
import { iisCodeKey, iisCodeLabel } from '../../../../core/editor/adapters/iisW3c.adapter';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createHttp5xxPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { IisW3cCodes, IisW3cSlowRoutes } from './IisW3cPanels';
import './IisW3cDashboard.css';
import type { IisW3cSummary } from '../../../../core/logs/analysis/iisW3cSummary';
import { IIS_W3C_NAME } from '../../../../core/logs/parsers/iisW3cSyntax';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { httpNumber } from '../http-access/httpAccessPresentation';

type Props = DashboardProps & { summary: IisW3cSummary };
type Target = { line?: number; range?: TableTimeRange; filters?: EditorFilterValues; trigger: HTMLButtonElement };

export function IisW3cDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<Target | null>(null);
  const filterChoices = useMemo(() => ({
    iisCode: summary.errorCodes.map(({ status, substatus }) => ({
      value: iisCodeKey(status, substatus),
      label: substatus === null ? status + ' · sin subestado' : iisCodeLabel(status, substatus),
    })),
  }), [summary.errorCodes]);

  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={
      <button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>
    } />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{IIS_W3C_NAME}</h1>
        <p>Tráfico, subestados y tiempos registrados por Microsoft IIS.</p></div>
      <div className="ll-dash-file ll-iis-file"><strong>{file.name}</strong><span>W3C · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{httpNumber.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de IIS">
      <MetricCard label="Peticiones" value={summary.requests} detail="Registros válidos del archivo" icon="file" tone="violet" />
      <MetricCard label="HTTP 4xx" value={summary.missingStatus === summary.requests ? 'Sin datos' : summary.statusFamilies['4xx']} detail="Respuestas de cliente" icon="warning" tone="orange" />
      <MetricCard label="HTTP 5xx" value={summary.missingStatus === summary.requests ? 'Sin datos' : summary.statusFamilies['5xx']} detail="Errores de servidor" icon="error" tone="pink" />
      <MetricCard label="Latencia p95" value={summary.p95Ms === null ? 'Sin datos' : httpNumber.format(summary.p95Ms) + ' ms'}
        detail={summary.latencySamples ? 'Estimación · ' + httpNumber.format(summary.latencySamples) + ' muestras' : 'Sin duraciones válidas'} icon="trend" tone="purple" />
    </section>
    {summary.missingStatus > 0 && <p className="ll-dash-muted">Peticiones sin estado HTTP registrado: {httpNumber.format(summary.missingStatus)}.</p>}
    <div className="ll-iis-overview">
      <NginxErrorTimeline kind="http" temporal={result.temporal}
        onShowPeak={(peak, trigger) => setEditor({ range: createHttp5xxPeakRange(peak.start, peak.end), trigger })} />
      <div className="ll-iis-side">
        <IisW3cCodes summary={summary} open={(code, trigger) => setEditor({ filters: { iisCode: code }, trigger })} />
        <IisW3cSlowRoutes summary={summary} open={(line, trigger) => setEditor({ line, trigger })} />
      </div>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={IIS_W3C_NAME} problem={null}
    initialLine={editor.line} peakRange={editor.range} initialFilters={editor.filters}
    totalRecords={summary.requests} filterChoices={filterChoices}
    onBack={() => {
      setEditor(null);
      requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
    }} />}
  </>;
}
