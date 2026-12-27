import { useState } from 'react';
import { PHP_ERROR_NAME } from '../../../../core/logs/parsers/phpError.parser';
import type { PhpErrorGroup, PhpErrorSummary } from '../../../../core/logs/analysis/phpErrorSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createPhpErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { NginxErrorTimeline } from '../nginx-error/components/NginxErrorTimeline';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import { SyslogRanking } from '../syslog/SyslogRanking';
import '../syslog/SyslogDashboard.css';

type Target = { trigger: HTMLButtonElement; line?: number; filters?: EditorFilterValues; range?: TableTimeRange };
const nf = new Intl.NumberFormat('es-ES');

export function PhpErrorDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: PhpErrorSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: PhpErrorGroup, trigger: HTMLButtonElement) =>
    setEditor({ filters: { [id]: group.name }, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{PHP_ERROR_NAME}</h1>
        <p>Diagnósticos nativos de PHP; cada traza pertenece a su evento original, no a errores adicionales.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>PHP Error Log · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de PHP Error Log">
      <MetricCard label="Eventos" value={summary.events} detail="Diagnósticos válidos" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.errors} detail="Fatales, recuperables, capturables y de sintaxis" icon="error" tone="pink" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Warning explícito" icon="warning" tone="orange" />
      <MetricCard label="Deprecated" value={summary.deprecated} detail="Diagnósticos de obsolescencia" icon="trend" tone="purple" />
    </section>
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="php-error" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createPhpErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Niveles del registro" description="Severidad original; no inferida a partir del mensaje." groups={summary.levels} onOpen={open('phpLevel')} />
      <SyslogRanking title="Archivos de origen" description="Archivos identificados explícitamente; hasta 12 grupos." groups={summary.files}
        omitted={summary.omittedFiles} onOpen={open('phpFile')} />
      <SyslogRanking title="Clases de excepción" description="Clases identificadas en diagnósticos Uncaught." groups={summary.exceptions}
        omitted={summary.omittedExceptions} onOpen={open('phpException')} />
      <section className="ll-dash-panel" aria-label="Últimos errores">
        <div className="ll-dash-panel-heading"><div><h2>Últimos errores</h2><p>En orden de archivo; abrir línea original.</p></div></div>
        {summary.latestErrors.length ? <ol className="ll-syslog-ranking">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: error.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{error.level} · {error.message}</code><small>{error.timestamp ?? 'Fecha no disponible'}</small></span><span>Línea {nf.format(error.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay errores registrados.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Trazas y fechas">
        <div className="ll-dash-panel-heading"><div><h2>Trazas y fechas</h2><p>La gráfica usa únicamente fechas con desfase explícito o UTC/GMT.</p></div></div>
        <p>{nf.format(summary.eventsWithTrace)} eventos con traza.</p>
        <p>{nf.format(summary.unresolvedTimezones)} eventos sin zona resuelta, excluidos de la gráfica UTC.</p>
        {summary.truncatedTraceEvents > 0 && <p className="ll-dash-muted">{nf.format(summary.truncatedTraceEvents)} trazas con vista previa limitada; consulta el archivo original.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={PHP_ERROR_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}

