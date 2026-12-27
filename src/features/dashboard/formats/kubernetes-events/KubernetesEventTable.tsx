import { useMemo, useState } from 'react';
import type { KubernetesEventRow } from '../../../../core/logs/analysis/kubernetesEventsSummary';

import { filterKubernetesRows } from './kubernetesEventFilters';

const PAGE_SIZE = 12;


export function KubernetesEventTable({ rows, onOpen }: { rows: KubernetesEventRow[]; onOpen: (line: number, trigger: HTMLButtonElement) => void }) {
  const [type, setType] = useState('');
  const [namespace, setNamespace] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => filterKubernetesRows(rows, type, namespace, query), [rows, type, namespace, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  return <section className="ll-dash-panel" aria-label="Eventos de Kubernetes">
    <h2>Eventos del archivo</h2>
    <div className="ll-k8s-filters">
      <label>Tipo<select value={type} onChange={(e) => { setType(e.target.value); setPage(0); }}>
        <option value="">Todos</option><option value="Warning">Warning</option><option value="Normal">Normal</option>
      </select></label>
      <label>Namespace exacto<input value={namespace} maxLength={253} onChange={(e) => { setNamespace(e.target.value); setPage(0); }} /></label>
      <label>Motivo, recurso o mensaje<input type="search" value={query} maxLength={512} onChange={(e) => { setQuery(e.target.value); setPage(0); }} /></label>
    </div>
    <p aria-live="polite">{filtered.length} de {rows.length} eventos. La búsqueda usa los primeros 512 caracteres de cada mensaje.</p>
    {filtered.length ? <div className="ll-k8s-table-wrap">
      <table className="ll-k8s-table"><thead><tr>
        <th scope="col">Hora UTC</th><th scope="col">Tipo / motivo</th><th scope="col">Namespace / recurso</th>
        <th scope="col">Mensaje</th><th scope="col">Ocurrencias</th><th scope="col">Original</th>
      </tr></thead><tbody>
        {filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row, i) => <tr key={page * PAGE_SIZE + i}>
          <td>{row.timestamp ?? '—'}</td><td><strong className={row.type === 'Warning' ? 'll-k8s-warning' : 'll-k8s-normal'}>{row.type}</strong><br /><span className="ll-k8s-reason">{row.reason}</span></td>
          <td>{row.namespace || '—'}<br />{row.resource}</td><td>{row.message}</td>
          <td>{row.occurrences}</td>
          <td><button className="ll-k8s-source" type="button" onClick={event => onOpen(row.line, event.currentTarget)}>Línea {row.line}</button></td>
        </tr>)}
      </tbody></table>
    </div> : <p className="ll-dash-empty">No hay eventos con estos filtros.</p>}
    {pages > 1 && <div className="ll-k8s-filters" aria-label="Paginación">
      <button className="ll-dash-new" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
      <span>Página {page + 1} de {pages}</span>
      <button className="ll-dash-new" type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Siguiente</button>
    </div>}
  </section>;
}
