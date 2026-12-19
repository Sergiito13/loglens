import type { CSSProperties } from 'react';
import type { HttpStatusFamilies, HttpStatusFamily } from '../../../../../core/logs/analysis/httpAccessOverview';
import { httpNumber, httpPercent, httpSeries, httpShare } from '../httpAccessPresentation';

interface Props {
  counts: HttpStatusFamilies;
  requests: number;
  onOpen: (status: HttpStatusFamily, trigger: HTMLButtonElement) => void;
}

export function HttpAccessStatusPanel({ counts, requests, onOpen }: Props) {
  return (
    <section className="ll-dash-panel ll-http-panel" aria-labelledby="ll-http-status">
      <div className="ll-dash-panel-heading"><div>
        <h2 id="ll-http-status">Distribución de respuestas</h2>
        <p>Proporción sobre el total. Selecciona una familia para ver sus peticiones.</p>
      </div></div>
      <ul className="ll-http-status-list">
        {httpSeries.filter(({ id }) => id !== '1xx' || counts[id] > 0).map(({ id, label, color }) => {
          const count = counts[id];
          const share = httpShare(count, requests);
          return (
            <li key={id} style={{ '--http-status-color': color } as CSSProperties}>
              <button type="button" className="ll-http-status-row" disabled={count === 0}
                aria-label={id + ', ' + label + ': ' + httpNumber.format(count) + ' (' + httpPercent.format(share) + ')'}
                onClick={(event) => onOpen(id, event.currentTarget)}>
                <span className="ll-http-status-name">{id}</span>
                <span className="ll-http-status-track" aria-hidden="true">
                  <span style={{ width: (share * 100) + '%' }} />
                </span>
                <span className="ll-http-status-value"><strong>{httpNumber.format(count)}</strong><small>{httpPercent.format(share)}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
