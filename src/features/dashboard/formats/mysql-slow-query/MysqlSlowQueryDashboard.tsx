import { useState } from 'react';
import { MYSQL_SLOW_QUERY_FORMAT, MYSQL_SLOW_QUERY_NAME } from '../../../../core/logs/parsers/mysqlSlowQuery.parser';
import { MYSQL_SLOW_BANDS, type MysqlSlowQueryDashboardSummary, type MysqlSlowQueryRankingRow } from '../../../../core/logs/analysis/mysqlSlowQueryDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import type { DashboardProps } from '../../types';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import { LogExplorer } from '../../../explorer/LogExplorer';
import './MysqlSlowQueryDashboard.css';

const nf = new Intl.NumberFormat('es-ES');
const pct = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, style: 'percent' });
function formatDuration(micros: string | number): string {
  const value = BigInt(micros);
  const fraction = (value % 1_000_000n).toString().padStart(6, '0').replace(/0+$/u, '');
  return nf.format(value / 1_000_000n) + (fraction ? ',' + fraction : '') + ' s';
}
const share = (n: string, total: string) => BigInt(total) > 0n ? Number(BigInt(n) * 10000n / BigInt(total)) / 10000 : 0;
const groupFilter = (row: MysqlSlowQueryRankingRow): EditorFilterValues => ({ queryGroup: JSON.stringify([row.database, row.fingerprint]) });
type Target = { line?: number; filters?: EditorFilterValues; trigger: HTMLButtonElement };
type Open = (target: Target) => void;

function DurationBands({ summary, open }: { summary: MysqlSlowQueryDashboardSummary; open: Open }) {
  return <section className="ll-dash-panel" aria-label="Distribución de duración">
    <div className="ll-mysql-heading"><div><h2>Distribución de duración</h2><p>Consultas lentas por tramo de latencia real.</p></div><span>QUERY TIME</span></div>
    <div className="ll-mysql-bands">{MYSQL_SLOW_BANDS.map((band, i) => {
      const count = summary.durationBands[band.id];
      const ratio = summary.statements ? count / summary.statements : 0;
      return <button type="button" className={'ll-mysql-band ll-mysql-band-' + i} key={band.id} disabled={!count}
        onClick={event => open({ filters: { queryBand: band.id }, trigger: event.currentTarget })}>
        <span>{band.label}</span><strong>{nf.format(count)}</strong>
        <span className="ll-mysql-track"><i style={{ width: ratio * 100 + '%' }} /></span><small>{pct.format(ratio)} del total</small>
      </button>;
    })}</div>
  </section>;
}

function ScanRanking({ summary, open }: { summary: MysqlSlowQueryDashboardSummary; open: Open }) {
  return <section className="ll-dash-panel">
    <div className="ll-mysql-heading"><div><h2>Mayor volumen de lectura</h2><p>Formas SQL según filas examinadas acumuladas.</p></div><span>TOP 5</span></div>
    {summary.scanRanking.length ? <ol className="ll-mysql-read">{summary.scanRanking.map(row =>
      <li key={JSON.stringify([row.database, row.fingerprint])}><button type="button" onClick={event => open({ filters: groupFilter(row), trigger: event.currentTarget })}>
        <span className="ll-mysql-read-text"><code>{row.fingerprint}</code><small>{row.database ?? 'Base no indicada'} · {nf.format(row.count)} ejecuciones</small>
          <span className="ll-mysql-track"><i style={{ width: share(row.rowsExamined, summary.rowsExamined) * 100 + '%' }} /></span></span>
        <strong>{nf.format(BigInt(row.rowsExamined))}</strong>
      </button></li>)}</ol> : <p className="ll-dash-empty">No hay consultas agrupables.</p>}
  </section>;
}

export function MysqlSlowQueryDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: MysqlSlowQueryDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  const events = result.mysqlSlowQuery?.events ?? 0;
  const admin = result.mysqlSlowQuery?.administrativeCommands ?? 0;
  const previewNote = summary.overflowStatements > 0 || summary.ungroupableStatements > 0;
  const metrics = [
    { label: 'Consultas lentas', value: summary.statements, detail: 'Solo sentencias SQL', icon: 'file', tone: 'violet', filters: { statementKind: 'sql' }, enabled: summary.statements > 0 },
    { label: 'Tiempo acumulado', value: formatDuration(summary.totalUs), detail: 'Suma del tiempo de ejecución', icon: 'trend', tone: 'pink', filters: { statementKind: 'sql' }, enabled: summary.statements > 0 },
    { label: 'Espera de bloqueo', value: formatDuration(summary.totalLockUs), detail: nf.format(summary.lockStatements) + ' consultas con espera', icon: 'warning', tone: 'orange', filters: { queryActivity: 'lock' }, enabled: summary.lockStatements > 0 },
    { label: 'Filas examinadas', value: nf.format(BigInt(summary.rowsExamined)), detail: 'Lecturas acumuladas', icon: 'critical', tone: 'purple', filters: { queryActivity: 'scan' }, enabled: summary.scanningStatements > 0 },
  ] as const;
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} actions={<button type="button" className="ll-dash-new" onClick={event => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>} />
    <section className="ll-dash-intro">
      <div><p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p><h1>{MYSQL_SLOW_QUERY_NAME}</h1>
        <p>Identifica qué consultas acumulan más tiempo, examinan más filas o esperan bloqueos.</p></div>
      <div className="ll-dash-file ll-mysql-file"><strong>{file.name}</strong><span>{formatFileSize(file.size)}</span><span>{nf.format(result.invalidLines)} líneas sin interpretar</span></div>
    </section>
    <section className="ll-dash-metrics" aria-label="Rendimiento SQL">
      {metrics.map(({ filters, enabled, ...metric }) => <div className="ll-mysql-metric" key={metric.label}><MetricCard {...metric} />
        <button type="button" className="ll-mysql-metric-action" disabled={!enabled} aria-label={'Ver ' + metric.label + ' en el editor'}
          onClick={event => setEditor({ filters: filters as EditorFilterValues, trigger: event.currentTarget })} /></div>)}
    </section>
    <div className="ll-mysql-panels">
      <div className="ll-mysql-wide"><DurationBands summary={summary} open={setEditor} /></div>
      <ScanRanking summary={summary} open={setEditor} />
      <section className="ll-dash-panel ll-mysql-focal">
        <div className="ll-mysql-heading"><div><h2>Peor ejecución individual</h2><p>El máximo registrado, no una estimación.</p></div><span>MÁXIMO</span></div>
        {summary.maxLineNumber !== null ? <button className="ll-mysql-max" type="button" onClick={event => setEditor({ line: summary.maxLineNumber ?? undefined, trigger: event.currentTarget })}>
          <span>QUERY TIME</span><strong>{formatDuration(summary.maxUs)}</strong><small>Ir a la consulta original · Línea {nf.format(summary.maxLineNumber)} ↗</small></button>
          : <p className="ll-dash-empty">No hay sentencias SQL.</p>}
        <dl className="ll-mysql-context"><div><dt>Grupos SQL identificados</dt><dd>{nf.format(summary.groups)}</dd></div>
          <div><dt>Consultas agrupables</dt><dd>{nf.format(summary.groupedStatements)}</dd></div></dl>
        {admin > 0 && <button className="ll-dash-new" type="button" onClick={event => setEditor({ filters: { statementKind: 'administrator-command' }, trigger: event.currentTarget })}>{nf.format(admin)} comandos administrativos ↗</button>}
        <p className="ll-dash-muted">La duración acumulada no equivale al tiempo de reloj; varias consultas pueden coincidir.</p>
      </section>
      <section className="ll-dash-panel ll-mysql-wide" aria-label="Consultas por tiempo acumulado">
        <div className="ll-mysql-heading"><div><h2>Consultas con más tiempo acumulado</h2><p>Los literales se sustituyen por <code>?</code>; las bases se mantienen separadas. Pulsa una forma SQL para ver todas sus ejecuciones.</p></div><span>TOP 25</span></div>
        {previewNote && <p role="status" className="ll-dash-note">Ranking parcial: {nf.format(summary.ungroupableStatements)} sin agrupar y {nf.format(summary.overflowStatements)} fuera del límite de {nf.format(summary.groupLimit)} grupos. Totales completos.</p>}
        {summary.ranking.length === 0 ? <p className="ll-dash-empty">No hay consultas agrupables en este archivo.</p> :
          <div className="ll-mysql-table-scroll"><table className="ll-mysql-table">
            <thead><tr><th>Forma SQL / base</th><th>Veces</th><th>Tiempo total</th><th>Máximo</th><th>Filas examinadas</th><th>Original</th></tr></thead>
            <tbody>{summary.ranking.map(row => <tr key={JSON.stringify([row.database, row.fingerprint])}>
              <th scope="row"><button type="button" className="ll-mysql-query" onClick={event => setEditor({ filters: groupFilter(row), trigger: event.currentTarget })}><code>{row.fingerprint}</code><small>{row.database ?? 'Sin dato'} ↗</small></button></th>
              <td>{nf.format(row.count)}</td><td><strong className="ll-mysql-cost">{formatDuration(row.totalUs)}</strong><span className="ll-mysql-track"><i style={{ width: share(row.totalUs, summary.totalUs) * 100 + '%' }} /></span></td>
              <td>{formatDuration(row.maxUs)}</td><td>{nf.format(BigInt(row.rowsExamined))}</td>
              <td><button type="button" className="ll-mysql-source" onClick={event => setEditor({ line: row.lineNumber, trigger: event.currentTarget })}>Línea {nf.format(row.lineNumber)} ↗</button></td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </div>
  </DashboardLayout>
    {editor && <LogExplorer file={file} formatId={MYSQL_SLOW_QUERY_FORMAT} format={MYSQL_SLOW_QUERY_NAME} problem={null} totalRecords={events}
      initialFilters={editor.filters} initialLine={editor.line} onBack={() => { setEditor(null); requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true })); }} />}
  </>;
}
