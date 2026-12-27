import { useState } from 'react';
import { ELASTICSEARCH_SERVER_NAME } from '../../../../core/logs/parsers/elasticsearchServer.parser';
import type { ElasticsearchGroup, ElasticsearchSummary } from '../../../../core/logs/analysis/elasticsearchServerSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createElasticsearchErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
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
const dimensions = [
  ['cluster', 'Clústeres'], ['node', 'Nodos'], ['logger', 'Loggers'], ['exceptionType', 'Tipos de excepción'],
] as const;

export function ElasticsearchDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: ElasticsearchSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: ElasticsearchGroup, trigger: HTMLButtonElement) => setEditor({ filters: { [id]: group.name }, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{ELASTICSEARCH_SERVER_NAME}</h1>
        <p>Diagnósticos ECS nativos del servidor Elasticsearch, dataset elasticsearch.server.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>JSON estructurado · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de Elasticsearch">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel WARN" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="Niveles ERROR y FATAL" icon="error" tone="pink" />
      <MetricCard label="Con excepción" value={summary.exceptionEvents} detail="Campo error.type observado" icon="trend" tone="purple" />
    </section>
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="elasticsearch" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createElasticsearchErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Severidades" description="Niveles explícitos del servidor" groups={summary.levels} onOpen={open('level')} />
      {dimensions.map(([key, title]) => <SyslogRanking key={key} title={title}
        description={'Hasta 12 grupos por nombre literal, ordenados por errores. Sin dato: ' + nf.format(summary.missing[key]) + ' eventos.'}
        groups={summary.groups[key]} omitted={summary.omitted[key]} onOpen={open(key)} />)}
      <section className="ll-dash-panel" aria-label="Últimos errores">
        <div className="ll-dash-panel-heading"><div><h2>Últimos errores</h2><p>Ordenados por fecha UTC; abrir línea original.</p></div></div>
        {summary.latestErrors.length ? <ol className="ll-syslog-ranking">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: error.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{error.level} · {error.message}</code><small>{error.timestamp}</small></span><span>Línea {nf.format(error.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay errores registrados.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={ELASTICSEARCH_SERVER_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
