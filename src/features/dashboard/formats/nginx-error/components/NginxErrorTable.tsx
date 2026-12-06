import type { TableSession } from '../../../../../core/logs/processing/tableSession';
import { Fragment, useEffect, useMemo, useState } from 'react';

import type { LogEntry } from '../../../../../core/logs/parsers/types';

import type { LogProcessingResult } from '../../../../../core/logs/processing/types';

/* ==========================================================
   TYPES
========================================================== */

interface NginxErrorTableProps {
  session: TableSession;
  file: File;
  onOpenInEditor?: (file: File, line: number) => void;
  result: LogProcessingResult;

  selectedSeverities: readonly string[];

  onSelectSeverity: (severity: string) => void;

  onClearSeverityFilters: () => void;
}

/* ==========================================================
   FORMATTER
========================================================== */

const nf = new Intl.NumberFormat('es-ES');

/* ==========================================================
   BADGE
========================================================== */

function badge(level: string) {
  if (level === 'error') return 'error';

  if (level === 'warn') return 'warn';

  if (level === 'crit' || level === 'alert' || level === 'emerg') {
    return 'critical';
  }

  return 'other';
}

/* ==========================================================
   COMPONENT
========================================================== */

export function NginxErrorTable({
  session,
  file,
  onOpenInEditor,
  result,
  selectedSeverities,
  onSelectSeverity,
  onClearSeverityFilters,
}: NginxErrorTableProps) {
  const [search, setSearch] = useState('');
  const levels = useMemo(() => {
    return Object.keys(result.levelCounts)
      .filter((level) => result.levelCounts[level] > 0)
      .sort((a, b) => result.levelCounts[b] - result.levelCounts[a]);
  }, [result.levelCounts]);

  const selectValue =
    selectedSeverities.length === 0
      ? 'all'
      : selectedSeverities.length === 1
        ? selectedSeverities[0]
        : 'multiple';

  /* ========================================================
     FULL FILE SELECTED COUNT
  ======================================================== */

  const selectedTotal =
    selectedSeverities.length === 0
      ? result.parsedLines
      : selectedSeverities.reduce(
          (total, severity) => total + (result.levelCounts[severity] ?? 0),
          0,
        );

  return (
    <section className="ll-dash-panel ll-dash-table-panel" id="ll-nginx-records">
      {/* HEADER */}

      <div className="ll-dash-table-heading">
        <div>
          <h2>Explorador de registros</h2>
        </div>

        {/* FILTERS */}

        <div className="ll-dash-controls">
          <input
            type="search"
            value={search}
            placeholder="Buscar mensaje..."
            aria-label="Buscar registros"
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />

          <select
            aria-label="Filtrar por severidad"
            value={selectValue}
            onChange={(event) => {
              const value = event.target.value;

              if (value === 'all') {
                onClearSeverityFilters();
              } else {
                onSelectSeverity(value);
              }
            }}
          >
            <option value="all">Todas las severidades</option>

            {selectedSeverities.length > 1 && (
              <option value="multiple" disabled>
                {selectedSeverities.length} severidades seleccionadas
              </option>
            )}

            {levels.map((level) => (
              <option key={level} value={level}>
                {level.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ACTIVE FILTER INFORMATION */}

      {selectedSeverities.length > 0 && (
        <div className="ll-nginx-table-active-filter">
          <span>
            Filtrando:{' '}
            <strong>{selectedSeverities.map((level) => level.toUpperCase()).join(' + ')}</strong>
          </span>

          <span>{nf.format(selectedTotal)} eventos en el archivo completo</span>

          <button type="button" onClick={onClearSeverityFilters}>
            Limpiar filtros
          </button>
        </div>
      )}

      <Results
        session={session}
        key={JSON.stringify([search, selectedSeverities])}
        file={file}
        text={search}
        levels={selectedSeverities}
        onOpenInEditor={onOpenInEditor}
      />
    </section>
  );
}

type Answer = { id: number; rows?: LogEntry[]; total?: number; error?: string };

function Results({
  session,
  file,
  text,
  levels,
  onOpenInEditor,
}: Pick<NginxErrorTableProps, 'file' | 'onOpenInEditor' | 'session'> & {
  text: string;
  levels: readonly string[];
}) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [reply, setReply] = useState<Answer | null>(null);
  useEffect(() => session.query({text, levels}, page, response => setReply({...response, id: page})), [session, text, levels, page]);
  const answer = reply?.id === page || reply?.id === -1 ? reply : null;
  const rows = answer?.rows ?? [];
  const pages = Math.ceil((answer?.total ?? 0) / 25);
  function go(next: number) {
    setSelected(null);
    setPage(next);
  }
  function toggle(line: number) {
    setSelected((old) => (old === line ? null : line));
  }
  return (
    <>
      <p role="status" className="ll-dash-note">
        {answer
          ? (answer.error ??
            `${nf.format(answer.total ?? 0)} ${answer.total === 1 ? 'coincidencia' : 'coincidencias'}`)
          : 'Buscando registros…'}
      </p>
      {/* TABLE */}

      <div className="ll-dash-table-scroller">
        <table>
          <thead>
            <tr>
              <th>FECHA Y HORA</th>
              <th>NIVEL</th>
              <th>MENSAJE</th>
              <th>PID</th>
              <th>DETALLE</th>
            </tr>
          </thead>

          <tbody>
            {rows.map((entry) => (
              <Fragment key={entry.lineNumber}>
                <tr onClick={() => toggle(entry.lineNumber)}>
                  <td className="ll-dash-nowrap">{entry.timestamp?.replace('T', ' ') ?? '—'}</td>

                  <td>
                    <span className={`ll-dash-severity ll-dash-severity--${badge(entry.level)}`}>
                      {entry.level}
                    </span>
                  </td>

                  <td className="ll-dash-message">{entry.message}</td>

                  <td>{entry.metadata.processId ?? '—'}</td>

                  <td>
                    <button
                      type="button"
                      className="ll-nginx-detail-button"
                      aria-expanded={selected === entry.lineNumber}
                    >
                      {selected === entry.lineNumber ? 'Plegar' : 'Ver'}
                    </button>
                  </td>
                </tr>
                {selected === entry.lineNumber && (
                  <tr>
                    <td colSpan={5}>
                      <div
                        className="ll-nginx-detail"
                        role="region"
                        aria-label="Detalle del registro seleccionado"
                      >
                        <div className="ll-nginx-detail-heading">
                          <h3>Registro — línea {entry.lineNumber}</h3>

                          <button
                            type="button"
                            className="ll-nginx-detail-button"
                            onClick={() => setSelected(null)}
                          >
                            Cerrar
                          </button>
                        </div>

                        <p>
                          <strong>Fecha:</strong> {entry.timestamp?.replace('T', ' ') ?? '—'}
                          {' · '}
                          <strong>Nivel:</strong> {entry.level}
                        </p>

                        <p>
                          <strong>PID:</strong> {entry.metadata.processId ?? '—'}
                          {' · '}
                          <strong>Hilo:</strong> {entry.metadata.threadId ?? '—'}
                          {' · '}
                          <strong>Conexión:</strong> {entry.metadata.connectionId ?? '—'}
                        </p>

                        {onOpenInEditor && (
                          <button
                            type="button"
                            className="ll-nginx-detail-button"
                            onClick={() => onOpenInEditor(file, entry.lineNumber)}
                          >
                            Abrir en el editor
                          </button>
                        )}
                        <pre>{entry.raw}</pre>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>

        {answer && !answer.error && rows.length === 0 && (
          <p className="ll-dash-empty">No se encontraron registros con estos filtros.</p>
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Páginas de registros" className="ll-dash-controls">
          <button
            type="button"
            className="ll-nginx-detail-button"
            disabled={!page}
            onClick={() => go(0)}
          >
            Primera
          </button>
          <button
            type="button"
            className="ll-nginx-detail-button"
            disabled={!page}
            onClick={() => go(page - 1)}
          >
            Anterior
          </button>
          <span>
            Página {nf.format(page + 1)} de {nf.format(pages)}
          </span>
          <button
            type="button"
            className="ll-nginx-detail-button"
            disabled={page + 1 >= pages}
            onClick={() => go(page + 1)}
          >
            Siguiente
          </button>
          <button
            type="button"
            className="ll-nginx-detail-button"
            disabled={page + 1 >= pages}
            onClick={() => go(pages - 1)}
          >
            Última
          </button>
        </nav>
      )}
    </>
  );
}
