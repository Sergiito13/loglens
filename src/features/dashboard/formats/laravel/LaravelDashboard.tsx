import { useState } from 'react';
import type { LaravelExceptionScope } from '../../../../core/editor/types';
import { LARAVEL_FORMAT, LARAVEL_NAME } from '../../../../core/logs/parsers/laravel.parser';
import { createLaravelErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import type { LogProcessingResult } from '../../../../core/logs/processing/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { LaravelExceptionPanel } from './LaravelExceptionPanel';
import { LaravelLevelPanel } from './LaravelLevelPanel';
import { LaravelTriagePanel } from './LaravelTriagePanel';
import './LaravelDashboard.css';

const number = new Intl.NumberFormat('es-ES');
const percent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });

type Props = DashboardProps & { summary: NonNullable<LogProcessingResult['laravel']> };
type EditorTarget = { trigger: HTMLButtonElement; exception?: LaravelExceptionScope; range?: TableTimeRange; level?: string };

export function LaravelDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const { levelCounts, temporal } = result;
  const errors = levelCounts.ERROR ?? 0;
  const critical = (levelCounts.CRITICAL ?? 0) + (levelCounts.ALERT ?? 0) + (levelCounts.EMERGENCY ?? 0);

  return (
    <>
      <DashboardLayout>
        <DashboardHeader onNewFile={onNewFile} actions={
          <button type="button" className="ll-dash-new" onClick={(event) => setEditor({ trigger: event.currentTarget })}>
            Abrir en el editor
          </button>
        } />
        <section className="ll-dash-intro">
          <div>
            <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
            <h1>Laravel / Monolog</h1>
            <p>Localiza las excepciones, la línea registrada y qué revisar primero.</p>
          </div>
          <div className="ll-dash-file">
            <strong>{file.name}</strong>
            <span>{formatFileSize(file.size)}</span>
            {result.invalidLines > 0 && <span>{number.format(result.invalidLines)} líneas sin interpretar</span>}
          </div>
        </section>

        <section className="ll-dash-metrics ll-laravel-metrics" aria-label="Resumen de Laravel">
          <MetricCard label="Eventos" value={summary.events} detail="Archivo completo" icon="trend" tone="violet" />
          <MetricCard label="Errores" value={errors} detail={percent.format(summary.events ? errors / summary.events : 0) + ' del total · ERROR'} icon="error" tone="pink" />
          <MetricCard label="Críticos" value={critical} detail="CRITICAL, ALERT y EMERGENCY" icon="critical" tone="orange" />
          <MetricCard label="Excepciones" value={summary.eventsWithExceptionClass} detail="Eventos con clase identificada" icon="file" tone="purple" />
        </section>

        <div className="ll-laravel-overview">
          <LaravelTriagePanel groups={summary.exceptionRanking.groups} omittedEvents={summary.exceptionRanking.omittedEvents}
            onOpen={(exception, trigger) => setEditor({ exception, trigger })} />
          <NginxErrorTimeline kind="laravel" temporal={temporal} onShowPeak={(peak, trigger) =>
            setEditor({ range: createLaravelErrorPeakRange(peak.start, peak.end), trigger })} />
          <LaravelLevelPanel counts={levelCounts} total={summary.events} onOpen={(level, trigger) => setEditor({ level, trigger })} />
          <LaravelExceptionPanel ranking={summary.exceptionRanking} onOpen={(exception, trigger) => setEditor({ exception, trigger })} />
        </div>
      </DashboardLayout>
      {editor && (
        <LogExplorer file={file} formatId={LARAVEL_FORMAT} format={LARAVEL_NAME} problem={null}
          totalRecords={summary.events} laravelException={editor.exception} peakRange={editor.range}
          initialFilters={editor.level ? { level: editor.level } : undefined} onBack={() => {
            setEditor(null);
            requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
          }} />
      )}
    </>
  );
}
