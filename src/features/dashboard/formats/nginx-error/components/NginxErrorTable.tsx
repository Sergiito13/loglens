import type { TableSession } from '../../../../../core/logs/processing/tableSession';
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import {
  PAGE_SIZE,
  hasTableFilters,
  tableQueryKey,
  type Query,
} from '../../../../../core/logs/processing/nginxTableQuery';
import {
  RECORD_ROW_HEIGHT,
  rebaseRecordWindow,
  recordOffset,
  recordsInWindow,
  recordViewport,
  scrollWindowStart,
} from './nginxRecordViewport';
import { NginxCopyButton } from './NginxCopyButton';
import { NginxTableTimeFilter } from './NginxTableTimeFilter';
import type { TableTimeRange } from '../../../../../core/logs/processing/tableTimeRange';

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
  search: string;
  onChangeSearch: (search: string) => void;
  range: TableTimeRange | null;
  onChangeRange: (range: TableTimeRange | null) => void;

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
  search,
  onChangeSearch,
  range,
  onChangeRange,
  selectedSeverities,
  onSelectSeverity,
  onClearSeverityFilters,
}: NginxErrorTableProps) {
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
          <h2 tabIndex={-1} id="ll-nginx-records-title">Explorador de registros</h2>
        </div>

        {/* FILTERS */}

        <div className="ll-dash-controls">
          <input
            type="search"
            value={search}
            placeholder="Buscar mensaje..."
            aria-label="Buscar registros"
            onChange={(event) => onChangeSearch(event.target.value)}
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
          <NginxTableTimeFilter
            value={range}
            onChange={onChangeRange}
            firstTime={result.temporal?.firstTime}
            lastTime={result.temporal?.lastTime}
          />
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
            Quitar filtro de severidad
          </button>
        </div>
      )}

      <Results
        session={session}
        key={tableQueryKey({ text: search, levels: selectedSeverities, range })}
        file={file}
        text={search}
        levels={selectedSeverities}
        range={range}
        onOpenInEditor={onOpenInEditor}
      />
    </section>
  );
}

type LoadedRecords = {
  total: number | null;
  pages: Map<number, LogEntry[]>;
  error: string | null;
};

function Results({
  session,
  file,
  text,
  levels,
  range,
  onOpenInEditor,
}: Pick<NginxErrorTableProps, 'file' | 'onOpenInEditor' | 'session'> & Query) {
  const scroller = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLTableSectionElement>(null);
  const pendingScroll = useRef<number | null>(null);
  const [view, setView] = useState({ origin: 0, top: 0 });
  const [height, setHeight] = useState(400);
  const [selection, setSelection] = useState<{ index: number; line: number } | null>(null);
  const [detailNode, setDetailNode] = useState<HTMLTableRowElement | null>(null);
  const [detailHeight, setDetailHeight] = useState(0);
  const [pageInput, setPageInput] = useState('');
  const [loaded, setLoaded] = useState<LoadedRecords>({
    total: null,
    pages: new Map(),
    error: null,
  });
  const total = loaded.total ?? 0;
  const count = recordsInWindow(view.origin, total);
  const detail =
    selection && selection.index >= view.origin && selection.index < view.origin + count
      ? { index: selection.index - view.origin, height: detailHeight }
      : null;
  const visible = recordViewport(count, view.top, height, detail);

  const firstPage = Math.floor((view.origin + visible.start) / PAGE_SIZE);
  const lastPage = Math.floor((view.origin + visible.end - 1) / PAGE_SIZE);
  const anchorPage = Math.floor((view.origin + visible.first) / PAGE_SIZE);
  let requestPage: number | undefined;
  if (loaded.total == null) {
    requestPage = 0;
  } else if (count > 0) {
    if (!loaded.pages.has(anchorPage)) {
      requestPage = anchorPage;
    } else {
      for (let page = firstPage; page <= lastPage; page++) {
        if (!loaded.pages.has(page)) {
          requestPage = page;
          break;
        }
      }
    }
  }

  useEffect(() => {
    if (requestPage === undefined || loaded.error) return;
    return session.query({ text, levels, range }, requestPage, (response) => {
      setLoaded((previous) => {
        if (response.error) return { ...previous, error: response.error };
        const pages = new Map(
          [...previous.pages].filter(([page]) => Math.abs(requestPage - page) <= 4),
        );
        pages.set(requestPage, response.rows ?? []);
        return { total: response.total ?? 0, pages, error: null };
      });
    });
  }, [session, text, levels, range, requestPage, loaded.error]);

  useLayoutEffect(() => {
    const viewport = scroller.current;
    const tableHeader = header.current;
    if (!viewport || !tableHeader) return;
    const observer = new ResizeObserver(() => {
      setHeight(Math.max(RECORD_ROW_HEIGHT, viewport.clientHeight - tableHeader.offsetHeight));
    });
    observer.observe(viewport);
    observer.observe(tableHeader);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!detailNode) return;
    const observer = new ResizeObserver(() => setDetailHeight(detailNode.offsetHeight));
    observer.observe(detailNode);
    return () => observer.disconnect();
  }, [detailNode]);

  useLayoutEffect(() => {
    if (pendingScroll.current === null || !scroller.current) return;
    const top = pendingScroll.current;
    pendingScroll.current = null;
    const viewport = scroller.current;
    viewport.scrollTop = top;
    if (viewport.scrollTop !== top) {
      const actualTop = viewport.scrollTop;
      const frame = requestAnimationFrame(() => {
        setView((previous) => (previous === view ? { ...previous, top: actualTop } : previous));
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [view]);

  function scroll(top: number) {
    // Limit the native scroll surface to a rolling window: browser element heights
    // are capped long before the largest logs supported by the worker.
    const range = recordViewport(count, top, height, detail);
    const origin = rebaseRecordWindow(view.origin, count, total, range.first, range.last);
    if (origin === view.origin) {
      setView((previous) => (previous.top === top ? previous : { origin, top }));
      return;
    }

    const anchor = view.origin + range.first;
    const nextCount = recordsInWindow(origin, total);
    const nextDetail =
      selection && selection.index >= origin && selection.index < origin + nextCount
        ? { index: selection.index - origin, height: detailHeight }
        : null;
    const offsetInRecord = top - recordOffset(range.first, detail);
    const nextTop = recordOffset(anchor - origin, nextDetail) + offsetInRecord;
    pendingScroll.current = nextTop;
    setView({ origin, top: nextTop });
  }

  function jump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const page = Number(pageInput);
    if (!Number.isInteger(page) || page < 1 || page > Math.ceil(total / PAGE_SIZE)) return;
    const anchor = (page - 1) * PAGE_SIZE;
    const origin = scrollWindowStart(anchor, total);
    const top = recordOffset(anchor - origin, null);
    pendingScroll.current = top;
    setView({ origin, top });
    setSelection(null);
    setDetailHeight(0);
    setPageInput('');
    scroller.current?.focus({ preventScroll: true });
  }

  function toggle(index: number, line: number) {
    setSelection((old) => (old?.index === index ? null : { index, line }));
    setDetailHeight(0);
  }

  const pagedRecords = Array.from({ length: visible.end - visible.start }, (_, offset) => {
    const localIndex = visible.start + offset;
    const index = view.origin + localIndex;
    return { index, entry: loaded.pages.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE] };
  });
  const topSpace = recordOffset(visible.start, detail);
  const bottomSpace = recordOffset(count, detail) - recordOffset(visible.end, detail);
  const pages = Math.ceil(total / PAGE_SIZE);
  const filtered = hasTableFilters({ text, levels, range });
  const caption = filtered
    ? total === 1
      ? 'coincidencia'
      : 'coincidencias'
    : total === 1
      ? 'registro'
      : 'registros';

  return (
    <>
      <div
        className="ll-dash-table-scroller ll-nginx-record-scroll"
        tabIndex={0}
        role="region"
        aria-label="Registros con scroll continuo"
        ref={scroller}
        style={{ '--record-row-height': `${RECORD_ROW_HEIGHT}px` } as CSSProperties}
        onScroll={(event) => scroll(event.currentTarget.scrollTop)}
      >
        <table>
          <thead ref={header}>
            <tr>
              <th scope="col">FECHA Y HORA</th>
              <th scope="col">NIVEL</th>
              <th scope="col">MENSAJE</th>
            </tr>
          </thead>

          <tbody>
            {topSpace > 0 && (
              <tr aria-hidden="true" className="ll-nginx-record-gap">
                <td colSpan={3} style={{ height: topSpace }} />
              </tr>
            )}
            {pagedRecords.map(({ index, entry }) => {
              if (!entry) {
                return (
                  <tr aria-hidden="true" key={index} className="ll-nginx-record-placeholder">
                    <td colSpan={3}>
                      <span />
                    </td>
                  </tr>
                );
              }
              const expanded = selection?.index === index && selection.line === entry.lineNumber;
              const detailId = `nginx-record-${entry.lineNumber}`;
              const metadata = [
                ['PID', entry.metadata.processId],
                ['Hilo', entry.metadata.threadId],
                ['Conexión', entry.metadata.connectionId],
              ].filter(([, value]) => value != null);

              return (
                <Fragment key={index}>
                  <tr
                    className={`ll-nginx-record-row${expanded ? ' ll-nginx-record-row--expanded' : ''}`}
                    onClick={() => toggle(index, entry.lineNumber)}
                    data-record-index={index}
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
                          toggle(index, entry.lineNumber);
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
                    <tr className="ll-nginx-record-detail-row" ref={setDetailNode}>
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
            {bottomSpace > 0 && (
              <tr aria-hidden="true" className="ll-nginx-record-gap">
                <td colSpan={3} style={{ height: bottomSpace }} />
              </tr>
            )}
          </tbody>
        </table>
        {loaded.total === 0 && (
          <p className="ll-dash-empty">No se encontraron registros con estos filtros.</p>
        )}
      </div>

      <div className="ll-nginx-record-footer">
        <div>
          <span>
            {loaded.total !== null &&
              (total > 0
                ? `${nf.format(view.origin + visible.first + 1)}–${nf.format(view.origin + visible.last)} de ${nf.format(total)} ${caption}`
                : `0 ${caption}`)}
          </span>
          {loaded.error ? (
            <div className="ll-nginx-record-load" role="status">
              {loaded.error}{' '}
              <button
                type="button"
                className="ll-nginx-detail-button"
                onClick={() => setLoaded((old) => ({ ...old, error: null }))}
              >
                Reintentar
              </button>
            </div>
          ) : (
            requestPage !== undefined && (
              <span className="ll-nginx-record-load" role="status">
                {loaded.total === null ? 'Buscando registros…' : 'Cargando registros…'}
              </span>
            )
          )}
        </div>

        {pages > 1 && (
          <form
            className="ll-nginx-record-jump"
            onSubmit={jump}
            aria-label="Saltar en los registros"
          >
            <label htmlFor="ll-nginx-jump-page">Ir a página</label>
            <input
              id="ll-nginx-jump-page"
              type="number"
              inputMode="numeric"
              min={1}
              max={pages}
              step={1}
              required
              value={pageInput}
              placeholder="N.º"
              title={`Páginas disponibles: 1–${nf.format(pages)}`}
              onChange={(event) => setPageInput(event.target.value)}
            />
            <button type="submit" className="ll-nginx-detail-button">
              Ir
            </button>
          </form>
        )}
      </div>
    </>
  );
}
