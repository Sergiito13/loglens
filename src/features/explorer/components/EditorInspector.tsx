import { inspectLogLine } from '../../../core/editor/inspectLine';
import type { EditorAdapter } from '../../../core/editor/adapters/types';
import type { EditorProblemSummary, ExplorerLine } from '../../../core/editor/types';

interface Props {
  adapter?: EditorAdapter;
  row: ExplorerLine | null;
  problem: EditorProblemSummary | null;
  onCopy: (row: ExplorerLine) => void;
  onClose: () => void;
  onSearch: (text: string) => void;
}

const nf = new Intl.NumberFormat('es-ES');

export function EditorInspector({ adapter, row, problem, onCopy, onClose, onSearch }: Props) {
  const inspection = inspectLogLine(row, adapter);
  return <aside className="ll-editor__inspector" aria-label="Inspector de registros">
    <div className="ll-editor__panel-head"><strong>ⓘ Inspector</strong><button type="button" title="Ocultar inspector" aria-label="Ocultar inspector" onClick={onClose}>×</button></div>
    <div className="ll-editor__inspector-body">
      <span className="ll-editor__label">Línea seleccionada</span>
      {row ? <>
        <div className="ll-editor__line-badges"><strong>Ln {nf.format(row.number)}</strong>{inspection?.badge && <span className={`ll-editor-token--${inspection.badge.kind}`}>{inspection.badge.label}</span>}</div>
        {inspection ? (
          inspection.fields.length > 0 && <dl>{inspection.fields.map(({ id, label, value }) => <div key={id}><dt>{label}</dt><dd>{value == null ? '—' : String(value)}</dd></div>)}</dl>
        ) : <p className="ll-editor__muted">{row.truncated ? 'Vista parcial: metadatos no disponibles.' : 'Línea sin formato reconocido.'}</p>}
        <h3>Mensaje {row.truncated ? 'parcial' : 'original'}</h3>
        <pre>{inspection?.message ?? row.text}</pre>
        <h3>Acciones rápidas</h3>
        <button type="button" disabled={row.truncated} onClick={() => onCopy(row)}>Copiar registro</button>
        {inspection?.actions.map((action) => <button key={action.id} type="button" onClick={() => onSearch(action.query)}>{action.label}</button>)}
      </> : <p className="ll-editor__muted">Selecciona una línea para consultar sus metadatos.</p>}
      {problem && <div className="ll-editor__problem-info"><h3>Problema investigado</h3><span>{nf.format(problem.count)} coincidencias en el análisis</span><span>Primera: {problem.firstSeen?.replace('T', ' ') ?? '—'}</span><span>Última: {problem.lastSeen?.replace('T', ' ') ?? '—'}</span></div>}
    </div>
  </aside>;
}
