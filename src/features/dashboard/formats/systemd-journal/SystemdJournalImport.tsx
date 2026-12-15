import { useState } from 'react';
import { SYSTEMD_JOURNAL_FORMAT, SYSTEMD_JOURNAL_NAME } from '../../../../core/logs/parsers/systemdJournalJson.parser';
import { LogExplorer } from '../../../explorer/LogExplorer';
import type { DashboardProps } from '../../types';

export function SystemdJournalImport({ file, result, onNewFile }: DashboardProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  return (
    <main className="ll-dash-page">
      <div className="ll-dash-container">
        <h1>{SYSTEMD_JOURNAL_NAME}</h1>
        <p>Importación completada: {result.parsedLines.toLocaleString('es-ES')} eventos válidos
          y {result.invalidLines.toLocaleString('es-ES')} líneas no válidas.</p>
        <button className="ll-dash-new" type="button" onClick={() => setEditorOpen(true)}>Abrir en el editor</button>
        <button className="ll-dash-new" type="button" onClick={onNewFile}>Importar otro archivo</button>
      </div>
      {editorOpen && <LogExplorer file={file} formatId={SYSTEMD_JOURNAL_FORMAT} format={SYSTEMD_JOURNAL_NAME}
        problem={null} totalRecords={result.parsedLines} onBack={() => setEditorOpen(false)} backLabel="Volver a la importación" />}
    </main>
  );
}
