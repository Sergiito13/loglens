import type { TableSession } from '../../../../../core/logs/processing/tableSession';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { NginxCopyButton } from './NginxCopyButton';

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
  useEffect(
    () => session.query({ text, levels }, page, (response) => setReply({ ...response, id: page })),
    [session, text, levels, page],
  );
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
            </tr>
          </thead>

          <tbody>
            {rows.map((entry) => {
              const expanded = selected === entry.lineNumber;
              const detailId = `nginx-record-${entry.lineNumber}`;
              const metadata = [
                ['PID', entry.metadata.processId],
                ['Hilo', entry.metadata.threadId],
                ['Conexión', entry.metadata.connectionId],
              ].filter(([, value]) => value != null);

              return (
                <Fragment key={entry.lineNumber}>
                  <tr
                    className={`ll-nginx-record-row${expanded ? ' ll-nginx-record-row--expanded' : ''}`}
                    onClick={() => toggle(entry.lineNumber)}
                  >
                    <td className="ll-dash-nowrap">{entry.timestamp?.replace('T', ' ') ?? '-'}</td>
                    <td>
                      <span className={`ll-dash-severity ll-dash-severity--${badge(entry.level)}`}>
                        {entry.level}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ll-nginx-record-toggle"
                        aria-expanded={expanded}
                        aria-controls={expanded ? detailId : undefined}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle(entry.lineNumber);
                        }}
                      >
                        <span className="ll-nginx-record-message">{entry.message}</span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="ll-nginx-record-detail-row">
                      <td colSpan={3}>
                        <div
                          className="ll-nginx-detail"
                          id={detailId}
                          role="region"
                          aria-labelledby={`${detailId}-title`}
                        >
                          <div className="ll-nginx-detail-heading">
                            <h3 id={`${detailId}-title`}>
                              Registro · línea {nf.format(entry.lineNumber)}
                            </h3>
                            {onOpenInEditor && (
                              <button
                                type="button"
                                className="ll-nginx-record-action"
                                aria-label="Abrir en el editor"
                                data-tooltip="Abrir en el editor"
                                onClick={() => onOpenInEditor(file, entry.lineNumber)}
                              >
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm7 0v5h4M10 11l-2 2 2 2m4-4 2 2-2 2" />
                                </svg>
                              </button>
                            )}
                          </div>
                          {metadata.length > 0 && (
                            <dl className="ll-nginx-record-metadata">
                              {metadata.map(([label, value]) => (
                                <div key={String(label)}>
                                  <dt>{label}</dt>
                                  <dd>{value}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                          <div className="ll-nginx-record-raw">
                            <pre>{entry.raw}</pre>
                            <NginxCopyButton
                              value={entry.raw}
                              label="Copiar registro"
                              compact
                              transientTooltip
                              className="ll-nginx-record-action ll-nginx-record-copy"
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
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
