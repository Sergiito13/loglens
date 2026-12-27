import { useState } from 'react';
import type { CloudTrailRow } from '../../../../core/logs/analysis/cloudTrailSummary';
const PAGE_SIZE = 25;

export function CloudTrailTable({ rows, onOpen }: { rows: CloudTrailRow[]; onOpen: (line: number) => void }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  return <section className="ll-dash-panel" aria-label="Eventos de CloudTrail">
    <h2>Eventos del documento</h2>
    <p>Horas UTC; solo tipo de identidad, sin identificadores personales. El registro original puede contener datos privados.</p>
    {rows.length ? <div className="ll-ct-table-wrap"><table className="ll-ct-table"><thead><tr>
      <th scope="col">Hora UTC</th><th scope="col">Servicio / operación</th><th scope="col">Tipo de identidad / región</th>
      <th scope="col">Código de error</th><th scope="col">Original</th>
    </tr></thead><tbody>
      {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(row => <tr key={row.record}>
        <td>{row.timestamp}</td><td><strong>{row.service}</strong><br />{row.action}</td>
        <td>{row.identityType}<br />{row.region}</td><td>{row.errorCode || 'Sin código'}</td>
        <td>Registro #{row.record}<br /><button type="button" className="ll-dash-new" onClick={() => onOpen(row.line)}>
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

