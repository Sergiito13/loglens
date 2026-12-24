import { useState } from 'react';
import { JOOMLA_NAME } from '../../../../core/logs/parsers/joomlaSyntax';
import type { JoomlaGroup, JoomlaSummary } from '../../../../core/logs/analysis/joomlaSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createJoomlaErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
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

export function JoomlaDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: JoomlaSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: JoomlaGroup, trigger: HTMLButtonElement) =>
    setEditor({ filters: { [id]: group.name }, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{JOOMLA_NAME}</h1>
        <p>Eventos del registro nativo de aplicaciones Joomla.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>FormattedtextLogger · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de Joomla">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Prioridad WARNING" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="ERROR, CRITICAL, ALERT y EMERGENCY" icon="error" tone="pink" />
      <MetricCard label="Otros" value={summary.events - summary.errors - summary.warnings} detail="NOTICE, INFO y DEBUG" icon="trend" tone="purple" />
    </section>
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="joomla" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createJoomlaErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Prioridades" description="Prioridad original del registro" groups={summary.levels} onOpen={open('level')} />
      <SyslogRanking title="Categorías" description="Las categorías con más errores entre las registradas" groups={summary.categories}
        omitted={summary.omittedCategories} onOpen={open('category')} />
      <section className="ll-dash-panel" aria-label="Últimos errores">
        <div className="ll-dash-panel-heading"><div><h2>Últimos errores</h2><p>Ordenados por fecha UTC; abrir línea original.</p></div></div>
        {summary.latestErrors.length ? <ol className="ll-syslog-ranking">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: error.line, trigger: event.currentTarget })}>
          <span className="ll-syslog-row-main"><code>{error.level} · {error.message}</code><small>{error.timestamp}</small></span><span>Línea {nf.format(error.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay errores registrados.</p>}
      </section>
    </div>
    {summary.missingCategories > 0 && <p className="ll-dash-muted">{nf.format(summary.missingCategories)} eventos sin categoría.</p>}
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={JOOMLA_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    filterChoices={{ category: summary.categories.map(group => ({ value: group.name, label: group.name })) }}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
