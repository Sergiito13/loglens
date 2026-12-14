import { useState } from 'react';
import { ASPNET_CORE_JSON_FORMAT, ASPNET_CORE_JSON_NAME } from '../../../../core/logs/parsers/aspnetCoreJson.parser';
import { LogExplorer } from '../../../explorer/LogExplorer';
import type { DashboardProps } from '../../types';
import './AspnetCoreImportResult.css';

const count = new Intl.NumberFormat('es-ES');

export function AspnetCoreImportResult({ file, result, onNewFile }: DashboardProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  return (
    <main className="ll-dash-page">
      <div className="ll-dash-container">
        <header className="ll-dash-header ll-aspnet-import">
          <div>
            <h1>{ASPNET_CORE_JSON_NAME}</h1>
            <p>{count.format(result.parsedLines)} eventos válidos · {count.format(result.invalidLines)} líneas no interpretadas</p>
          </div>
          <div className="ll-dash-identity ll-aspnet-import__actions">
            <button type="button" className="ll-dash-new" onClick={() => setEditorOpen(true)}>Abrir en el editor</button>
            <button type="button" className="ll-dash-new" onClick={onNewFile}>Importar otro archivo</button>
          </div>
        </header>
        {editorOpen && (
          <LogExplorer
            file={file}
            formatId={ASPNET_CORE_JSON_FORMAT}
            format={ASPNET_CORE_JSON_NAME}
            problem={null}
            totalRecords={result.parsedLines}
            onBack={() => setEditorOpen(false)}
            backLabel="Volver a la importación"
          />
        )}
      </div>
    </main>
  );
}
