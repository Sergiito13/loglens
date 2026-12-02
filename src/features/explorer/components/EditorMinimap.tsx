import { useMemo, useState } from 'react';
import { minimapPosition, minimapRange, minimapRatio } from '../../../core/editor/minimap';
import { collectMinimapRows, minimapWindow } from '../../../core/editor/minimapWindow';
import type { EditorPage, ExplorerLine } from '../../../core/editor/types';

export interface VisibleLines { first: number; last: number }
interface Props {
  density: readonly number[];
  queryDensity: readonly number[] | null;
  total: number;
  selected: number | null;
  visible: VisibleLines | null;
  disabled: boolean;
  page: EditorPage;
  gaps: Readonly<Record<string, ExplorerLine[]>>;
  onJump: (line: number) => void;
  onSelect: (row: ExplorerLine) => void;
}
const nf = new Intl.NumberFormat('es-ES');

export function EditorMinimap({ density, queryDensity, total, selected, visible, disabled, page, gaps, onJump, onSelect }: Props) {
  const [mode, setMode] = useState<'detail' | 'global'>('detail');
  const rows = useMemo(() => collectMinimapRows(page, gaps), [page, gaps]);
  const detail = minimapWindow(rows, visible?.first ?? selected);
  const bins = density.length;
  const first = detail[0]?.row.number;
  const last = detail[detail.length - 1]?.row.number;
  const hasQuery = queryDensity !== null;
  return (
    <aside className="ll-editor__minimap" aria-label="Mapa de registros">
      <span className="ll-editor__map-heading">Mapa</span>
      <div className="ll-editor__map-modes" role="group" aria-label="Escala del mapa">
        <button type="button" aria-pressed={mode === 'detail'} onClick={() => setMode('detail')} title="Líneas cargadas de la página actual">Vista</button>
        <button type="button" aria-pressed={mode === 'global'} onClick={() => setMode('global')} title="Distribución en todo el archivo">Todo</button>
      </div>
      <div className="ll-editor__map-caption" title={mode === 'detail' ? 'Cada marca representa una línea cargada, no las líneas plegadas' : 'Cada marca representa un tramo del archivo completo'}>
        {mode === 'detail' ? 'Líneas reales' : 'Archivo completo'}
      </div>
      {mode === 'detail' ? (
        <div className="ll-editor__map-body ll-editor__map-detail" aria-label="Líneas cargadas">
          {detail.map(({ row, queryMatch }) => {
            const active = visible !== null && row.number >= visible.first && row.number <= visible.last;
            const isSelected = selected === row.number;
            return (
              <button key={row.number} type="button" disabled={disabled} aria-current={isSelected ? 'true' : undefined}
                className={`ll-editor__map-bin${active ? ' is-visible' : ''}${isSelected ? ' is-selected' : ''}`}
                title={`Línea ${nf.format(row.number)}${row.related ? ' · problema' : ''}${queryMatch ? ' · filtro' : ''}`}
                aria-label={`Seleccionar línea ${nf.format(row.number)}${row.related ? ', coincide con el problema' : ''}${queryMatch ? ', coincide con el filtro' : ''}`}
                onClick={() => onSelect(row)}>
                <span className={`ll-editor__map-local-mark${row.related ? ' is-problem' : ''}${queryMatch ? ' is-query' : ''}`} />
                {queryMatch && <span className="ll-editor__map-local-query" />}
              </button>
            );
          })}
          {!detail.length && <span className="ll-editor__map-empty">Sin líneas</span>}
        </div>
      ) : (
        <div className="ll-editor__map-body ll-editor__map-global" aria-label="Distribución en todo el archivo">
          {density.map((count, i) => {
            const range = minimapRange(i, total, bins);
            const active = range.size > 0 && visible !== null && range.first <= visible.last && range.last >= visible.first;
            const hits = queryDensity?.[i] ?? 0;
            const ratio = minimapRatio(count, range.size);
            const queryRatio = minimapRatio(hits, range.size);
            const description = `Líneas ${nf.format(range.first)}–${nf.format(range.last)} · ${nf.format(count)} del problema${hasQuery ? ` · ${nf.format(hits)} de la consulta` : ''}`;
            return (
              <button key={i} type="button" className={`ll-editor__map-bin${active ? ' is-visible' : ''}`} disabled={disabled || !range.size}
                title={`${description} · Abrir archivo original`} aria-label={`Abrir archivo original en ${description}`} onClick={() => onJump(range.first)}>
                <span className="ll-editor__map-track">
                  {count > 0 && <i className="ll-editor__map-problem" style={{ width: `${ratio * 100}%` }} />}
                </span>
                {hasQuery && <span className="ll-editor__map-track ll-editor__map-query-track">
                  {hits > 0 && <i className="ll-editor__map-query" style={{ width: `${queryRatio * 100}%` }} />}
                </span>}
              </button>
            );
          })}
          {selected !== null && total > 0 && <span className="ll-editor__map-selected" style={{ top: `${minimapPosition(selected, total)}%` }} title={`Línea seleccionada: ${nf.format(selected)}`} aria-hidden="true" />}
          {!bins && <span className="ll-editor__map-empty">Sin datos</span>}
        </div>
      )}
      {mode === 'detail' && first !== undefined && last !== undefined && <span className="ll-editor__map-range" title={`${nf.format(detail.length)} líneas cargadas entre ${nf.format(first)} y ${nf.format(last)}`}>
        {nf.format(first)}–{nf.format(last)}
      </span>}
      <div className="ll-editor__map-legend" aria-label="Leyenda del mapa">
        <span title="Registros de contexto o distribución de líneas"><i className="is-normal"/>Contexto</span>
        <span title="Coincidencias del problema seleccionado"><i className="is-problem"/>Patrón</span>
        {hasQuery && <span title="Resultados de búsqueda o filtro"><i className="is-query"/>Filtro</span>}
        <span title="Línea seleccionada"><i className="is-selected"/>Selección</span>
        <span title="Rango visible en la consola"><i className="is-viewport"/>Visible</span>
      </div>
    </aside>
  );
}
