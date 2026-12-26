import { useState } from 'react';
import { MONGODB_JSON_NAME } from '../../../../core/logs/parsers/mongodbJson.parser';
import type { MongoGroup, MongoSummary } from '../../../../core/logs/analysis/mongodbJsonSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createMongoErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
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

export function MongodbDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: MongoSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: MongoGroup, trigger: HTMLButtonElement) => setEditor({ filters: { [id]: group.name }, trigger });
  const choices = (groups: MongoGroup[]) => groups.map(group => ({ value: group.name, label: group.name }));
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{MONGODB_JSON_NAME}</h1>
        <p>Diagnósticos estructurados nativos del servidor MongoDB.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>JSON estructurado · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de MongoDB">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Severidad W" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="Severidades E y F" icon="error" tone="pink" />
      <MetricCard label="Consultas lentas" value={summary.slowQueries} detail="Marcadas por MongoDB; no todas las operaciones" icon="trend" tone="purple" />
    </section>
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="mongodb" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createMongoErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Severidades" description="Niveles registrados, sin inferir por el mensaje" groups={summary.levels} onOpen={open('level')} />
      <SyslogRanking title="Componentes" description="Categorías del servidor, ordenadas por errores" groups={summary.components}
        omitted={summary.omittedComponents} onOpen={open('component')} />
      <SyslogRanking title="Contextos" description="Hilos o contextos originales con más errores" groups={summary.contexts}
        omitted={summary.omittedContexts} onOpen={open('context')} />
      <section className="ll-dash-panel" aria-label="Últimos errores">
        <div className="ll-dash-panel-heading"><div><h2>Últimos errores</h2><p>Ordenados por fecha UTC; abrir línea original.</p></div></div>
        {summary.latestErrors.length ? <ol className="ll-syslog-ranking">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: error.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{error.level} · {error.message}</code><small>{error.timestamp}</small></span><span>Línea {nf.format(error.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay errores registrados.</p>}
      </section>
      <section className="ll-dash-panel" aria-label="Consultas lentas observadas">
        <div className="ll-dash-panel-heading"><div><h2>Consultas lentas observadas</h2><p>Solo mensajes «Slow query». Con duración: {nf.format(summary.timedSlowQueries)}.</p></div></div>
        {summary.slowQueries > 0 && <button type="button" className="ll-dash-new" onClick={event => setEditor({ filters: { slowQuery: 'true' }, trigger: event.currentTarget })}>Ver consultas lentas</button>}
        {summary.slowP95Ms !== null && <p className="ll-syslog-context">P95 estimado: {nf.format(summary.slowP95Ms)} ms · Máxima: {nf.format(summary.slowMaxMs ?? 0)} ms</p>}
        {summary.slowest.length ? <ol className="ll-syslog-ranking">{summary.slowest.map(query =>
          <li key={query.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: query.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{query.namespace ?? query.context}</code><small>{query.timestamp}</small></span>
            <span className="ll-syslog-count"><strong>{nf.format(query.durationMs)} ms</strong><small>Línea {nf.format(query.line)}</small></span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay consultas con duración válida registrada.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={MONGODB_JSON_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    filterChoices={{ component: choices(summary.components), context: choices(summary.contexts) }}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
