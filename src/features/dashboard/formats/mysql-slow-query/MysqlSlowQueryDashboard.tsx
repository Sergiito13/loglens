import { ReportButton } from '../../components/report/ReportButton';
import { useState } from 'react';
import { MYSQL_SLOW_QUERY_FORMAT, MYSQL_SLOW_QUERY_NAME } from '../../../../core/logs/parsers/mysqlSlowQuery.parser';
import type { MysqlSlowQueryDashboardSummary } from '../../../../core/logs/analysis/mysqlSlowQueryDashboardSummary';
import type { DashboardProps } from '../../types';
import { LogExplorer } from '../../../explorer/LogExplorer';
import './MysqlSlowQueryDashboard.css';

const nf = new Intl.NumberFormat('es-ES');

function formatDuration(micros: string | number): string {
  const value = BigInt(micros);
  const fraction = (value % 1_000_000n).toString().padStart(6, '0').replace(/0+$/u, '');
  return nf.format(value / 1_000_000n) + (fraction ? ',' + fraction : '') + ' s';
}

export function MysqlSlowQueryDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: MysqlSlowQueryDashboardSummary }) {
  const [editor, setEditor] = useState<{ line?: number } | null>(null);
  const events = result.mysqlSlowQuery?.events ?? 0;
  const admin = result.mysqlSlowQuery?.administrativeCommands ?? 0;
  const previewNote = summary.overflowStatements > 0 || summary.ungroupableStatements > 0;
  return <main className="ll-dash-page">
    <div className="ll-dash-container ll-slow-query">
      <header className="ll-slow-query__heading">
        <div><h1>{MYSQL_SLOW_QUERY_NAME}</h1><p>{file.name} · Análisis local de los registros presentes en este archivo</p></div>
        <div className="ll-slow-query__actions">
          <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir editor</button>
          <ReportButton />
          <button type="button" className="ll-dash-new" onClick={onNewFile}>Importar otro archivo</button>
        </div>
      </header>
      <dl className="ll-slow-query__cards">
        <div><dt>Consultas lentas</dt><dd>{nf.format(summary.statements)}</dd></div>
        <div><dt>Tiempo acumulado</dt><dd>{formatDuration(summary.totalUs)}</dd></div>
        <div><dt>Espera de bloqueo</dt><dd>{formatDuration(summary.totalLockUs)}</dd></div>
        <div><dt>Filas examinadas</dt><dd>{nf.format(BigInt(summary.rowsExamined))}</dd></div>
      </dl>
      <p>{nf.format(admin)} comandos administrativos fuera del ranking · {nf.format(result.invalidLines)} líneas no interpretadas.</p>
      {summary.maxLineNumber !== null && <button className="ll-dash-new" type="button"
        onClick={() => setEditor({ line: summary.maxLineNumber ?? undefined })}>Abrir consulta más lenta ({formatDuration(summary.maxUs)})</button>}
      <section aria-label="Consultas por tiempo acumulado">
        <h2>Consultas con más tiempo acumulado</h2>
        <p>Los literales se sustituyen por <code>?</code>. La base indicada agrupa por separado; cuando no consta, no se presupone una.</p>
        {previewNote && <p role="status">Ranking parcial: {nf.format(summary.ungroupableStatements)} consultas sin agrupar por formato o longitud y {nf.format(summary.overflowStatements)} fuera del límite de {nf.format(summary.groupLimit)} grupos. Los totales sí incluyen todas las consultas válidas.</p>}
        {summary.ranking.length === 0 ? <p>No hay consultas agrupables en este archivo.</p> :
          <div className="ll-slow-query__table"><table>
            <thead><tr><th>Forma de la consulta</th><th>Base indicada</th><th>Veces</th><th>Tiempo total</th><th>Máximo</th><th>Filas examinadas</th><th>Original</th></tr></thead>
            <tbody>{summary.ranking.map((row) => <tr key={JSON.stringify([row.database, row.fingerprint])}>
              <td><code>{row.fingerprint}</code></td><td>{row.database ?? 'Sin dato'}</td>
              <td>{nf.format(row.count)}</td><td>{formatDuration(row.totalUs)}</td>
              <td>{formatDuration(row.maxUs)}</td><td>{nf.format(BigInt(row.rowsExamined))}</td>
              <td><button type="button" className="ll-dash-new" onClick={() => setEditor({ line: row.lineNumber })}>Línea {nf.format(row.lineNumber)}</button></td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </div>
    {editor && <LogExplorer file={file} formatId={MYSQL_SLOW_QUERY_FORMAT} format={MYSQL_SLOW_QUERY_NAME}
      problem={null} totalRecords={events} initialLine={editor.line} onBack={() => setEditor(null)} />}
  </main>;
}
