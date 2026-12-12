import { useState } from 'react';
import { DOCKER_COMPOSE_FORMAT, DOCKER_COMPOSE_NAME } from '../../../../core/logs/parsers/dockerCompose.parser';
import type { DockerComposeSummary } from '../../../../core/logs/analysis/dockerComposeSummary';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { DashboardProps } from '../../types';
import './DockerComposeDashboard.css';

type Props = DashboardProps & { summary: DockerComposeSummary };
type EditorSelection = { container?: string };

const number = new Intl.NumberFormat('es-ES');
const share = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const PAGE_SIZE = 12;

function ComposeTime({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value ? <time dateTime={value}>{displayTimestamp(value)}</time> : 'Sin datos'}</dd>
    </div>
  );
}

export function DockerComposeDashboard({ file, result, summary, onNewFile }: Props) {
  const [editor, setEditor] = useState<EditorSelection | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const needle = search.trim().toLowerCase();
  const containers = summary.containers.filter(({ container }) => container.toLowerCase().includes(needle));
  const pageCount = Math.ceil(containers.length / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const displayed = containers.slice(start, start + PAGE_SIZE);
  const incomplete = summary.omittedContainerLines > 0;

  return (
    <DashboardLayout>
      <DashboardHeader onNewFile={onNewFile} />
      <section className="ll-dash-intro">
        <div>
          <h1>{DOCKER_COMPOSE_NAME}</h1>
          <p>Compara la actividad por contenedor y abre sus líneas en el archivo original.</p>
        </div>
        <div className="ll-dash-file">
          <strong>{file.name}</strong>
          <span>{formatFileSize(file.size)}</span>
          <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir explorador</button>
        </div>
      </section>

      <section className="ll-dash-panel" aria-labelledby="compose-summary">
        <div className="ll-dash-panel-heading">
          <div>
            <h2 id="compose-summary">Resumen del archivo</h2>
            <p>El archivo de Compose combina salidas. Estos recuentos no miden errores ni severidad.</p>
          </div>
        </div>
        <dl className="ll-compose-stats">
          <div><dt>Líneas de Compose</dt><dd>{number.format(summary.lines)}</dd></div>
          <div><dt>{incomplete ? 'Contenedores en el resumen' : 'Contenedores'}</dt><dd>{number.format(summary.containers.length)}</dd></div>
          <div><dt>Líneas sin interpretar</dt><dd>{number.format(result.invalidLines)}</dd></div>
        </dl>
        <dl className="ll-compose-range" aria-label="Intervalo del archivo en UTC">
          <ComposeTime label="Primera línea (UTC)" value={summary.firstTimestamp} />
          <ComposeTime label="Última línea (UTC)" value={summary.lastTimestamp} />
        </dl>
      </section>

      <section className="ll-dash-panel" aria-labelledby="compose-containers">
        <div className="ll-dash-table-heading">
          <div>
            <h2 id="compose-containers">Actividad por contenedor</h2>
            <p>Selecciona un contenedor para abrir sus registros. Horas en UTC.</p>
          </div>
          <div className="ll-dash-controls">
            <input type="search" aria-label="Buscar contenedores" placeholder="Buscar contenedores"
              value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
          </div>
        </div>
        {incomplete && (
          <p className="ll-dash-note">
            <strong>Resumen parcial.</strong> {number.format(summary.omittedContainerLines)} líneas válidas no
            aparecen desglosadas por contenedor. Sí están incluidas en el total y se pueden consultar en el editor.
          </p>
        )}
        {displayed.length === 0 ? (
          <p className="ll-dash-empty" role="status">No hay contenedores en el resumen que coincidan.</p>
        ) : (
          <ul className="ll-compose-list">
            {displayed.map(({ container, lines, firstTimestamp, lastTimestamp }) => (
              <li key={container}>
                <button type="button" className="ll-compose-row" aria-label={'Ver registros de ' + container}
                  onClick={() => setEditor({ container })}>
                  <span className="ll-compose-name">{container}</span>
                  <span className="ll-compose-volume">
                    <strong>{number.format(lines)} {lines === 1 ? 'línea' : 'líneas'}</strong>
                    <small>{lines / summary.lines < 0.001 ? '<' + share.format(0.001) : share.format(lines / summary.lines)} del total válido</small>
                  </span>
                  <span className="ll-compose-times">
                    <span>Primera: <time dateTime={firstTimestamp}>{displayTimestamp(firstTimestamp)}</time></span>
                    <span>Última: <time dateTime={lastTimestamp}>{displayTimestamp(lastTimestamp)}</time></span>
                  </span>
                  <span className="ll-compose-arrow" aria-hidden="true">→</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pageCount > 1 && <nav className="ll-compose-pages" aria-label="Páginas de contenedores">
          <button type="button" className="ll-dash-new" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
          <span role="status">Página {number.format(page + 1)} de {number.format(pageCount)}</span>
          <button type="button" className="ll-dash-new" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>Siguiente</button>
        </nav>}
      </section>

      {editor && <LogExplorer file={file} formatId={DOCKER_COMPOSE_FORMAT} format={DOCKER_COMPOSE_NAME}
        problem={null} totalRecords={summary.lines} initialContainer={editor.container}
        containerSuggestions={summary.containers.map(({ container }) => container)}
        onBack={() => setEditor(null)} backLabel="Volver a Docker Compose" />}
    </DashboardLayout>
  );
}

function displayTimestamp(value: string) {
  return value.replace('T', ' ').replace(/(\.\d*?[1-9])0+Z$/u, '$1Z').replace(/\.0+Z$/u, 'Z').replace(/Z$/u, '');
}
