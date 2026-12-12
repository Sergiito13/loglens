import { useState } from 'react';
import { DOCKER_COMPOSE_FORMAT, DOCKER_COMPOSE_NAME } from '../../../../core/logs/parsers/dockerCompose.parser';
import { LogExplorer } from '../../../explorer/LogExplorer';
import type { DashboardProps } from '../../types';

type Props = Pick<DashboardProps, 'file' | 'result' | 'onNewFile'>;

export function DockerComposeEditorEntry({ file, result, onNewFile }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <main className="ll-dash-page">
      <div className="ll-dash-container">
        <header className="ll-dash-header">
          <div className="ll-dash-identity">
            <img src="/LogLens_loglens-horizontal.svg" alt="LogLens" />
            <span className="ll-dash-title-pill">{DOCKER_COMPOSE_NAME}</span>
          </div>
          <button type="button" className="ll-dash-new" onClick={onNewFile}>Importar otro archivo</button>
        </header>
        <section className="ll-dash-intro">
          <div>
            <h1>{DOCKER_COMPOSE_NAME}</h1>
            <p>Consulta el archivo original y filtra por el nombre exacto del contenedor.</p>
            <button type="button" className="ll-dash-new" onClick={() => setOpen(true)}>Abrir explorador</button>
          </div>
        </section>
        {open && <LogExplorer file={file} formatId={DOCKER_COMPOSE_FORMAT} format={DOCKER_COMPOSE_NAME}
          problem={null} totalRecords={result.parsedLines}
          containerSuggestions={result.dockerCompose?.containers.map((item) => item.container)}
          onBack={() => setOpen(false)} backLabel="Volver a Docker Compose" />}
      </div>
    </main>
  );
}
