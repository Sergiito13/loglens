import { minimapPosition, minimapRange, minimapRatio } from '../../../core/editor/minimap';

export interface VisibleLines { first: number; last: number }
interface Props {
  density: readonly number[];
  queryDensity: readonly number[] | null;
  total: number;
  selected: number | null;
  visible: VisibleLines | null;
  disabled: boolean;
  onJump: (line: number) => void;
}
const nf = new Intl.NumberFormat('es-ES');

export function EditorMinimap({ density, queryDensity, total, selected, visible, disabled, onJump }: Props) {
  const bins = density.length;
  return (
    <aside className="ll-editor__minimap" aria-label="Mapa de distribución de registros">
      <span className="ll-editor__map-heading" title="Distribución por tramos de líneas físicas del archivo">Mapa</span>
      <div className="ll-editor__map-body">
        {density.map((count, i) => {
          const range = minimapRange(i, total, bins);
          const active = range.size > 0 && visible !== null && range.first <= visible.last && range.last >= visible.first;
          const hits = queryDensity?.[i] ?? 0;
          const description = `Líneas ${nf.format(range.first)}–${nf.format(range.last)} · ${nf.format(count)} del problema${queryDensity ? ` · ${nf.format(hits)} de la consulta` : ''}`;
          return (
            <button key={i} type="button" className={`ll-editor__map-bin${active ? ' is-visible' : ''}`} disabled={disabled || !range.size} title={range.size ? description : 'Tramo vacío'} aria-label={`Ir a ${description}`} onClick={() => onJump(range.first)}>
              <span className="ll-editor__map-track">
                {count > 0 && <i className="ll-editor__map-problem" style={{ width: `${minimapRatio(count, range.size) * 100}%` }} />}
                {hits > 0 && <i className="ll-editor__map-query" style={{ width: `${minimapRatio(hits, range.size) * 100}%` }} />}
              </span>
            </button>
          );
        })}
        {selected !== null && total > 0 && <span className="ll-editor__map-selected" style={{ top: `${minimapPosition(selected, total)}%` }} title={`Línea seleccionada: ${nf.format(selected)}`} aria-hidden="true" />}
      </div>
      <div className="ll-editor__map-legend" aria-label="Leyenda del mapa">
        <span title="Proporción de líneas del problema"><i className="is-problem"/>Patrón</span>
        {queryDensity && <span title="Resultados de búsqueda o filtro"><i className="is-query"/>Filtro</span>}
        <span title="Línea seleccionada"><i className="is-selected"/>Selec.</span>
        <span title="Tramos que contienen el rango visible"><i className="is-viewport"/>Vista</span>
      </div>
    </aside>
  );
}
