import { inspectLogLine } from '../../../core/editor/inspectLine';
import type { EditorAdapter, EditorFilterValues } from '../../../core/editor/adapters/types';
import type { EditorProblemSummary, ExplorerLine } from '../../../core/editor/types';

import type { LaravelTrace } from '../../../core/editor/laravelTrace';
import type { LogEntry } from '../../../core/logs/parsers/types';

interface Props {
  traceResult?: { trace: LaravelTrace | null; error?: string } | null;
  tracePending?: boolean;
  record?: LogEntry | null;
  recordPending?: boolean;
  recordError?: string;
  adapter?: EditorAdapter;
  row: ExplorerLine | null;
  problem: EditorProblemSummary | null;
  onCopy: (row: ExplorerLine) => void;
  onClose: () => void;
  onSearch: (text: string) => void;
  onFilter: (filters: EditorFilterValues) => void;
  onFilterBackend: (endpoint: string) => void;
  backendEndpoint?: string;
  filterDisabled: boolean;
}

const nf = new Intl.NumberFormat('es-ES');

export function EditorInspector({ adapter, row, problem, onCopy, onClose, onSearch, onFilter, onFilterBackend, backendEndpoint, filterDisabled, traceResult, tracePending, record, recordPending, recordError }: Props) {
  const inspection = record && adapter ? adapter.inspect(record) : inspectLogLine(row, adapter);
  return <aside className="ll-editor__inspector" aria-label="Inspector de registros">
    <div className="ll-editor__panel-head"><strong>ⓘ Inspector</strong><button type="button" title="Ocultar inspector" aria-label="Ocultar inspector" onClick={onClose}>×</button></div>
    <div className="ll-editor__inspector-body">
      <span className="ll-editor__label">Línea seleccionada</span>
      {row ? <>
        <div className="ll-editor__line-badges"><strong>Ln {nf.format(row.number)}</strong>{inspection?.badge && <span className={`ll-editor-token--${inspection.badge.kind}`}>{inspection.badge.label}</span>}</div>
        {inspection ? (
          inspection.fields.length > 0 && <dl>{inspection.fields.map((field) => <div key={field.id}>
            <dt>{field.label}</dt>
            {field.backendEndpoint ? <dd className="ll-editor__upstream">
              <span title={String(field.value ?? field.backendEndpoint)}>{field.backendEndpoint}</span>
              <button type="button" className="ll-editor__backend-filter" title={field.backendEndpoint === backendEndpoint ? 'Quitar filtro de backend' : 'Ver registros de este backend'}
                aria-label={`Ver registros del backend ${field.backendEndpoint}`}
                aria-pressed={field.backendEndpoint === backendEndpoint} disabled={filterDisabled}
                onClick={() => { if (field.backendEndpoint) onFilterBackend(field.backendEndpoint); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 5h16l-6 7v5l-4 2v-7z"/>
                </svg>
              </button>
            </dd> : <dd>{field.value == null ? '—' : String(field.value)}</dd>}
          </div>)}</dl>
        ) : <p className="ll-editor__muted">{row.truncated ? 'Vista parcial: metadatos no disponibles.' : 'Línea sin formato reconocido.'}</p>}
        <h3>Mensaje {row.truncated ? 'parcial' : 'original'}</h3>
        <pre>{inspection?.message ?? row.text}</pre>
        {inspection?.sections?.map(({ id, label, text }) => <details className="ll-editor__trace" key={`${row.number}:${id}`} open={id === 'statement'}>
          <summary>{label}</summary>
          <pre>{text}</pre>
        </details>)}
        {recordPending && <p className="ll-editor__muted" role="status">Leyendo consulta.</p>}
        {recordError && <p className="ll-editor__muted" role="status">{recordError}</p>}
        {tracePending && <p className="ll-editor__muted" role="status">Leyendo traza…</p>}
        {traceResult?.error && <p className="ll-editor__muted" role="status">{traceResult.error}</p>}
        {traceResult?.trace && <details className="ll-editor__trace" open key={row.number}>
          <summary>Traza · Líneas {nf.format(traceResult.trace.firstLine)}–{nf.format(traceResult.trace.lastLine)}</summary>
          {traceResult.trace.truncated && <p className="ll-editor__muted">Vista parcial. Consulta el archivo completo para ver el resto.</p>}
          {traceResult.trace.text && <pre>{traceResult.trace.text}</pre>}
        </details>}
        <h3>Acciones rápidas</h3>
        <button type="button" disabled={row.truncated} onClick={() => onCopy(row)}>{record ? 'Copiar línea' : 'Copiar registro'}</button>
        {inspection?.actions.map((action) => <button key={action.id} type="button" disabled={filterDisabled} onClick={() => action.filters ? onFilter(action.filters) : onSearch(action.query)}>{action.label}</button>)}
      </> : <p className="ll-editor__muted">Selecciona una línea para consultar sus metadatos.</p>}
      {problem && <div className="ll-editor__problem-info"><h3>Problema investigado</h3><span>{nf.format(problem.count)} coincidencias en el análisis</span><span>Primera: {problem.firstSeen?.replace('T', ' ') ?? '—'}</span><span>Última: {problem.lastSeen?.replace('T', ' ') ?? '—'}</span></div>}
    </div>
  </aside>;
}
