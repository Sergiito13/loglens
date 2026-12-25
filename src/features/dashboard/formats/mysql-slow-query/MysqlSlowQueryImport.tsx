import { ReportButton } from '../../components/report/ReportButton';
import { useState } from 'react';
import { MYSQL_SLOW_QUERY_FORMAT, MYSQL_SLOW_QUERY_NAME } from '../../../../core/logs/parsers/mysqlSlowQuery.parser';
import type { DashboardProps } from '../../types';
import { LogExplorer } from '../../../explorer/LogExplorer';

export function MysqlSlowQueryImport({ file, result, onNewFile }: DashboardProps) {
  const [editor, setEditor] = useState(false);
  const events = result.mysqlSlowQuery?.events ?? 0;
  return <main className="ll-dash-page">
    <div className="ll-dash-container">
      <h1>{MYSQL_SLOW_QUERY_NAME}</h1>
      <p>{new Intl.NumberFormat('es-ES').format(events)} registros reconocidos.</p>
      <button type="button" className="ll-dash-new" onClick={() => setEditor(true)}>Abrir editor</button>
      <ReportButton />
          <button type="button" className="ll-dash-new" onClick={onNewFile}>Importar otro archivo</button>
    </div>
    {editor && <LogExplorer file={file} formatId={MYSQL_SLOW_QUERY_FORMAT} format={MYSQL_SLOW_QUERY_NAME}
      problem={null} totalRecords={events} backLabel="Volver a la importación" onBack={() => setEditor(false)} />}
  </main>;
}
