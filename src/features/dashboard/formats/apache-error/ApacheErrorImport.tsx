import { ReportButton } from '../../components/report/ReportButton';
import { useState } from 'react';
import { APACHE_ERROR_FORMAT } from '../../../../core/logs/parsers/apacheError.parser';
import { LogExplorer } from '../../../explorer/LogExplorer';
import type { DashboardProps } from '../../types';

export function ApacheErrorImport({ file, result, onNewFile }: DashboardProps) {
  const [editor, setEditor] = useState(false);
  const format = new Intl.NumberFormat('es-ES');
  return <main className="ll-dash-page">
    <div className="ll-dash-container">
      <h1>Apache Error Log</h1>
      <p>{format.format(result.parsedLines)} eventos reconocidos · {format.format(result.invalidLines)} líneas no reconocidas</p>
      <button type="button" className="ll-dash-new" onClick={() => setEditor(true)}>Abrir en el editor</button>
      <ReportButton />
          <button type="button" className="ll-dash-new" onClick={onNewFile}>Importar otro archivo</button>
    </div>
    {editor && <LogExplorer file={file} formatId={APACHE_ERROR_FORMAT} format="Apache Error Log"
      problem={null} totalRecords={result.parsedLines} onBack={() => setEditor(false)} />}
  </main>;
}
