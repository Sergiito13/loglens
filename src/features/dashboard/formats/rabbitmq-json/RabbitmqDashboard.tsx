import { useState } from 'react';
import { RABBITMQ_JSON_NAME } from '../../../../core/logs/parsers/rabbitmqJson.parser';
import type { RabbitmqGroup, RabbitmqSummary } from '../../../../core/logs/analysis/rabbitmqJsonSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { createRabbitmqErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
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

export function RabbitmqDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: RabbitmqSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const open = (id: string) => (group: RabbitmqGroup, trigger: HTMLButtonElement) => setEditor({ filters: { [id]: group.name }, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{RABBITMQ_JSON_NAME}</h1>
        <p>Registro estructurado del broker, con dominios y PID Erlang originales.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>JSON estructurado · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de RabbitMQ">
      <MetricCard label="Eventos" value={summary.events} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Avisos" value={summary.warnings} detail="WARNING explícito" icon="warning" tone="orange" />
      <MetricCard label="Errores" value={summary.errors} detail="ERROR, CRITICAL, ALERT y EMERGENCY" icon="error" tone="pink" />
      <MetricCard label="Errores de conexión" value={summary.connectionErrors} detail="Dominio rabbitmq.connection" icon="trend" tone="purple" />
    </section>
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="rabbitmq" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        setEditor({ range: createRabbitmqErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Severidades" description="Niveles registrados, sin inferir por el mensaje." groups={summary.levels} onOpen={open('rabbitLevel')} />
      <SyslogRanking title="Dominios" description="Hasta 12 dominios originales con más errores." groups={summary.domains}
        omitted={summary.omittedDomains} onOpen={open('rabbitDomain')} />
      <SyslogRanking title="Procesos Erlang" description="Hasta 12 PID originales con más errores; no son PID del sistema operativo." groups={summary.processes}
        omitted={summary.omittedProcesses} onOpen={open('rabbitPid')} />
      <section className="ll-dash-panel" aria-label="Errores de conexión y canal">
        <div className="ll-dash-panel-heading"><div><h2>Conexiones y canales</h2><p>Solo errores con dominio explícito, no inferidos del texto.</p></div></div>
        <ul className="ll-syslog-ranking">{[['rabbitmq.connection', summary.connectionErrors], ['rabbitmq.channel', summary.channelErrors]].map(([domain, count]) =>
          <li key={domain}><button className="ll-syslog-row" type="button" onClick={event => setEditor({ filters: { rabbitDomain: String(domain), rabbitLevel: '@rabbit-errors' }, trigger: event.currentTarget })}>
            <code>{domain}</code><strong>{nf.format(Number(count))}</strong></button></li>)}</ul>
      </section>
      <section className="ll-dash-panel" aria-label="Últimos errores">
        <div className="ll-dash-panel-heading"><div><h2>Últimos errores</h2><p>Ordenados por fecha UTC; abrir línea original.</p></div></div>
        {summary.latestErrors.length ? <ol className="ll-syslog-ranking">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-syslog-row" onClick={event => setEditor({ line: error.line, trigger: event.currentTarget })}>
            <span className="ll-syslog-row-main"><code>{error.level} · {error.message}</code><small>{error.timestamp}</small></span><span>Línea {nf.format(error.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay errores registrados.</p>}
      </section>
    </div>
    {summary.missingDomains > 0 && <p className="ll-dash-muted">{nf.format(summary.missingDomains)} eventos sin dominio registrado.</p>}
  </DashboardLayout>
  {editor && <LogExplorer file={file} formatId={result.format} format={RABBITMQ_JSON_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
