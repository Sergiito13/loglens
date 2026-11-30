import { parseNginxErrorLine } from '../../../core/logs/parsers/nginxError.parser';
import type { ExplorerLine } from '../../../core/editor/types';
import type { NginxProblemSummary } from '../../../core/logs/analysis/nginxProblemPatterns';

const nf = new Intl.NumberFormat('es-ES');

export function EditorInspector({ row, problem, onCopy, onClose, onSearch }: { row: ExplorerLine | null; problem: NginxProblemSummary; onCopy: (row: ExplorerLine) => void; onClose: () => void; onSearch: (text: string) => void }) {
  const entry = row && !row.truncated ? parseNginxErrorLine(row.text, row.number) : null;
  const field = (name: string) => entry?.message.match(new RegExp(`(?:^|,\\s*)${name}:\\s*(?:"([^"]*)"|([^,]*))`, 'i'))?.slice(1).find((value) => value !== undefined)?.trim();
  const fields: [string, string | number | boolean | null | undefined][] = [
    ['Fecha', entry?.timestamp?.replace('T', ' ')], ['PID', entry?.metadata.processId], ['Hilo', entry?.metadata.threadId], ['Conexión', entry?.metadata.connectionId], ['Cliente', field('client')], ['Solicitud', field('request')], ['Upstream', field('upstream')], ['Host', field('host')], ['Servidor', field('server')],
  ];
  return <aside className="ll-editor__inspector" aria-label="Inspector de registros">
    <div className="ll-editor__panel-head"><strong>ⓘ Inspector</strong><button type="button" title="Ocultar inspector" aria-label="Ocultar inspector" onClick={onClose}>×</button></div>
    <div className="ll-editor__inspector-body">
      <span className="ll-editor__label">Línea seleccionada</span>
      {row ? <>
        <div className="ll-editor__line-badges"><strong>Ln {nf.format(row.number)}</strong>{entry && <span className={`ll-editor-token--level-${entry.level}`}>{entry.level.toUpperCase()}</span>}</div>
        {entry ? <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl> : <p className="ll-editor__muted">{row.truncated ? 'Vista parcial: metadatos no disponibles.' : 'Línea sin formato reconocido.'}</p>}
        <h3>Mensaje {row.truncated ? 'parcial' : 'original'}</h3>
        <pre>{entry?.message ?? row.text}</pre>
        <h3>Acciones rápidas</h3>
        <button type="button" disabled={row.truncated} onClick={() => onCopy(row)}>Copiar registro</button>
        {field('client') && <button type="button" onClick={() => onSearch(field('client')!)}>Buscar IP en el archivo</button>}
        {field('upstream') && <button type="button" onClick={() => onSearch(field('upstream')!)}>Buscar upstream en el archivo</button>}
      </> : <p className="ll-editor__muted">Selecciona una línea para consultar sus metadatos.</p>}
      <div className="ll-editor__problem-info"><h3>Problema investigado</h3><span>{nf.format(problem.count)} coincidencias en el análisis</span><span>Primera: {problem.firstSeen?.replace('T', ' ') ?? '—'}</span><span>Última: {problem.lastSeen?.replace('T', ' ') ?? '—'}</span></div>
    </div>
  </aside>;
}
