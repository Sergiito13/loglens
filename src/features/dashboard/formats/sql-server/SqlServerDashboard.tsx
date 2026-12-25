import { useState } from 'react';
import { SQL_SERVER_NAME } from '../../../../core/logs/parsers/sqlServerError.parser';
import type { SqlServerGroup, SqlServerSummary } from '../../../../core/logs/analysis/sqlServerErrorSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { sqlServerTextFile } from '../../../../core/logs/processing/sqlServerEncoding';
import { createSqlServerErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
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

export function SqlServerDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: SqlServerSummary }) {
  const [editor, setEditor] = useState<(Target & { file: File }) | null>(null);
  const [failure, setFailure] = useState('');
  async function openEditor(target: Target) {
    try { setFailure(''); setEditor({ ...target, file: await sqlServerTextFile(file) as File }); }
    catch (error) { setFailure(error instanceof Error ? error.message : 'No se pudo abrir el editor.'); }
  }
  const open = (id: string) => (group: SqlServerGroup, trigger: HTMLButtonElement) =>
    void openEditor({ filters: { [id]: group.name }, trigger });
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => void openEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{SQL_SERVER_NAME}</h1>
        <p>Diagnósticos de Database Engine. La hora registrada no incluye zona.</p></div>
      <div className="ll-dash-file"><strong>{file.name}</strong><span>ERRORLOG · {formatFileSize(file.size)}</span>
        {result.invalidLines > 0 && <span>{nf.format(result.invalidLines)} líneas sin interpretar</span>}</div>
    </section>
    <section className="ll-dash-metrics ll-syslog-metrics" aria-label="Resumen de SQL Server">
      <MetricCard label="Registros" value={summary.events} detail="Líneas con cabecera válida" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.errors} detail="Severidad explícita 11–25" icon="error" tone="pink" />
      <MetricCard label="Información" value={summary.informational} detail="Severidad explícita 0–10" icon="trend" tone="purple" />
      <MetricCard label="Sin severidad" value={summary.unknown} detail="No clasificados" icon="warning" tone="orange" />
    </section>
    {failure && <p role="alert">{failure}</p>}
    <div className="ll-syslog-overview">
      <NginxErrorTimeline kind="sql-server" temporal={result.temporal} onShowPeak={(peak, trigger) =>
        void openEditor({ range: createSqlServerErrorPeakRange(peak.start, peak.end), trigger })} />
      <SyslogRanking title="Procesos" description="Proceso o SPID registrado" groups={summary.processes} omitted={summary.omittedProcesses} onOpen={open('process')} />
      <SyslogRanking title="Códigos" description="Código de diagnóstico explícito" groups={summary.errorCodes} omitted={summary.omittedCodes} onOpen={open('errorNumber')} />
      <SyslogRanking title="Severidades" description="Nivel numérico explícito" groups={summary.severities} onOpen={open('severity')} />
      <section className="ll-dash-panel" aria-label="Últimos errores">
        <div className="ll-dash-panel-heading"><div><h2>Últimos errores</h2><p>Hora del servidor; abrir línea original.</p></div></div>
        {summary.latestErrors.length ? <ol className="ll-syslog-ranking">{summary.latestErrors.map(error =>
          <li key={error.line}><button type="button" className="ll-syslog-row" onClick={event => void openEditor({ line: error.line, trigger: event.currentTarget })}>
          <span className="ll-syslog-row-main"><code>{error.message}</code><small>{error.timestamp}</small></span><span>Línea {nf.format(error.line)}</span>
          </button></li>)}</ol> : <p className="ll-dash-muted">No hay errores con severidad explícita.</p>}
      </section>
    </div>
  </DashboardLayout>
  {editor && <LogExplorer file={editor.file} formatId={result.format} format={SQL_SERVER_NAME} problem={null} totalRecords={summary.events}
    initialLine={editor.line} initialFilters={editor.filters} peakRange={editor.range}
    onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
