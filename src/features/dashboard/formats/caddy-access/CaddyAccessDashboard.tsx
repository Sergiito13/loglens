import { useState } from 'react';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { HttpAccessActivityPanel } from '../http-access/components/HttpAccessActivityPanel';
import '../http-access/HttpAccessDashboard.css';
import { CADDY_ACCESS_NAME } from '../../../../core/logs/parsers/caddyAccessSyntax';
import type { CaddyAccessSummary } from '../../../../core/logs/analysis/caddyAccessSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import { createHttp5xxPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import type { DashboardProps } from '../../types';
import { CaddyHostRanking, CaddyLatencyBreakdown, CaddyResponseBreakdown, CaddySlowRoutes,
  type OpenCaddy } from './CaddyDiagnostics';
import { caddyLatency, caddyNumber } from './caddyPresentation';
import './CaddyAccessDashboard.css';

type Props = DashboardProps & { summary: CaddyAccessSummary };

export function CaddyAccessDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ line?: number; range?: TableTimeRange; filters?: EditorFilterValues; trigger: HTMLButtonElement } | null>(null);
  const open: OpenCaddy = (filters, trigger, line) => setEditor({ filters, trigger, line });
  const shares = (count: number) => summary.requests ? count / summary.requests * 100 : 0;
  const metrics = [
    { label: 'Peticiones', value: summary.requests, detail: 'Archivo completo', icon: 'file', tone: 'violet', filters: {}, disabled: !summary.requests },
    { label: 'HTTP 5xx', value: summary.statusFamilies['5xx'], detail: 'Errores de servidor', icon: 'error', tone: 'pink',
      percentage: shares(summary.statusFamilies['5xx']), filters: { status: '5xx' }, disabled: !summary.statusFamilies['5xx'] },
    { label: 'HTTP 4xx', value: summary.statusFamilies['4xx'], detail: 'Respuestas de cliente', icon: 'warning', tone: 'orange',
      percentage: shares(summary.statusFamilies['4xx']), filters: { status: '4xx' }, disabled: !summary.statusFamilies['4xx'] },
    { label: 'Latencia p95', value: caddyLatency(summary.p95Ms), detail: summary.latencySamples
      ? 'Estimación · ' + caddyNumber.format(summary.latencySamples) + ' muestras' : 'Sin duraciones válidas',
      icon: 'trend', tone: 'purple', filters: { duration: 'recorded' }, disabled: !summary.latencySamples },
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={
      <button type="button" className="ll-dash-new" onClick={event => open({}, event.currentTarget)}>Abrir en el editor</button>
    } />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{CADDY_ACCESS_NAME}</h1>
        <p>Identifica qué dominio falla, cuándo aumenta el error y dónde se concentra la latencia.</p></div>
      <div className="ll-dash-file ll-caddy-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{caddyNumber.format(result.invalidLines)} líneas sin interpretar</span>}
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Caddy">
      {metrics.map(({ filters, disabled, ...metric }) => <div className="ll-caddy-metric" key={metric.label}>
        <MetricCard {...metric} />
        <button type="button" className="ll-caddy-metric-action" aria-label={'Ver ' + metric.label + ' en el editor'}
          disabled={disabled} onClick={event => open(filters as EditorFilterValues, event.currentTarget)} />
      </div>)}
    </section>
    <div className="ll-caddy-panels">

      <HttpAccessActivityPanel activity={summary.activity} stacked={false} onOpenPeak={(_, trigger, start, end) => setEditor({ range: createHttp5xxPeakRange(start, end), trigger })} />

      <CaddyResponseBreakdown summary={summary} open={open} />
      <CaddyLatencyBreakdown summary={summary} open={open} />
      <CaddyHostRanking summary={summary} open={open} />
      <CaddySlowRoutes summary={summary} open={open} />
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={CADDY_ACCESS_NAME} problem={null}
    peakRange={editor.range} initialLine={editor.line} initialFilters={editor.filters} totalRecords={summary.requests}
    onBack={() => {
      setEditor(null);
      requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
    }} />}
  </>;
}