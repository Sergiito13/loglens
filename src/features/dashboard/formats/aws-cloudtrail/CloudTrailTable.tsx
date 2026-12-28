import { useMemo, useState, type MouseEvent } from 'react';
import { filterCloudTrailRows, type CloudTrailFilters } from './cloudTrailFilters';
import type { CloudTrailRow } from '../../../../core/logs/analysis/cloudTrailSummary';
const PAGE_SIZE = 12;

export function CloudTrailTable({ rows, onOpen }: { rows: CloudTrailRow[]; onOpen: (event: MouseEvent<HTMLButtonElement>, row: CloudTrailRow) => void }) {
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<CloudTrailFilters>({ outcome: '', service: '', identity: '', query: '' });
  const filtered = useMemo(() => filterCloudTrailRows(rows, filters), [rows, filters]);
  function update<K extends keyof CloudTrailFilters>(key: K, value: CloudTrailFilters[K]) {
    setFilters(current => ({ ...current, [key]: value }));
    setPage(0);
  }
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  return <section className="ll-dash-panel" aria-label="Eventos de CloudTrail">
    <h2>Eventos del documento</h2>
    <p>Horas UTC; solo tipo de identidad, sin identificadores personales. El registro original puede contener datos privados.</p>
    <p>En JSON compacto varios registros pueden compartir una línea; se muestra también su número dentro de Records.</p>
    <div className="ll-ct-filters">
      <label>Resultado<select value={filters.outcome} onChange={event => update('outcome', event.target.value as CloudTrailFilters['outcome'])}>
        <option value="">Todos</option><option value="error">Con código de error</option><option value="without-error">Sin código de error</option>
      </select></label>
      <label>Servicio exacto<input value={filters.service} maxLength={256} onChange={event => update('service', event.target.value)} /></label>
      <label>Tipo de identidad exacto<input value={filters.identity} maxLength={256} onChange={event => update('identity', event.target.value)} /></label>
      <label>Acción, región o código<input type="search" value={filters.query} maxLength={256} onChange={event => update('query', event.target.value)} /></label>
    </div>
    <p aria-live="polite">{filtered.length} de {rows.length} eventos.</p>
    {filtered.length ? <div className="ll-ct-table-wrap" tabIndex={0} role="region" aria-label="Registros del documento"><table className="ll-ct-table"><thead><tr>
      <th scope="col">Hora UTC</th><th scope="col">Servicio / operación</th><th scope="col">Tipo de identidad / región</th>
      <th scope="col">Código de error</th><th scope="col">Original</th>
    </tr></thead><tbody>
      {filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(row => <tr key={row.record}>
        <td>{row.timestamp}</td><td><strong>{row.service}</strong><br />{row.action}</td>
        <td>{row.identityType}<br />{row.region}</td><td>{row.errorCode || 'Sin código'}</td>
        <td>Registro #{row.record}<br /><button type="button" className="ll-dash-new" onClick={event => onOpen(event,row)}>
          Línea {row.line}{row.line !== row.endLine ? '–' + row.endLine : ''}
        </button></td>
      </tr>)}
    </tbody></table></div> : <p className="ll-dash-empty">Sin eventos.</p>}
    {pages > 1 && <div className="ll-ct-filters" aria-label="Paginación">
      <button className="ll-dash-new" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
      <span>Página {page + 1} de {pages}</span>
      <button className="ll-dash-new" type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Siguiente</button>
    </div>}
  </section>;
}

