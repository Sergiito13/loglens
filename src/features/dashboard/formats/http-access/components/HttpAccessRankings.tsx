import type { HttpAccessOverview, HttpDiagnosticRoute } from '../../../../../core/logs/analysis/httpAccessOverview';
import { httpNumber, httpPercent, httpShare } from '../httpAccessPresentation';

export type OpenHttpRoute = (route: HttpDiagnosticRoute, status: '5xx' | '404', trigger: HTMLButtonElement) => void;

function RouteButton({ route, onClick }: { route: HttpDiagnosticRoute; onClick: (event: React.MouseEvent<HTMLButtonElement>) => void }) {
  return (
    <button type="button" className="ll-http-route-link" onClick={onClick} title="Abrir peticiones en el editor">
      <span>{route.method}</span><code>{route.path}</code><span className="ll-http-open-mark" aria-hidden="true">↗</span>
    </button>
  );
}

export function HttpAccessServerRoutes({ ranking, total, onOpen }: {
  ranking: HttpAccessOverview['serverRoutes']; total: number; onOpen: OpenHttpRoute;
}) {
  return (
    <section className="ll-dash-panel ll-http-panel" aria-labelledby="ll-http-routes">
      <div className="ll-dash-panel-heading ll-http-panel-heading"><div>
        <h2 id="ll-http-routes">Rutas con más 5xx</h2>
        <p>Por método y ruta. Abre una fila para ver sus respuestas 5xx.</p>
      </div><span className="ll-http-pill">Orden: 5xx</span></div>
      {ranking.kind === 'limit' ? (
        <p className="ll-dash-muted">El archivo supera el límite de rutas distintas o contiene una ruta demasiado larga. No se muestra un ranking parcial.</p>
      ) : ranking.rows.length ? (
        <div className="ll-http-rankings">
          <div className="ll-http-rank-head" aria-hidden="true">
            <span>Ruta</span><div><span>Peticiones</span><span>4xx</span><span>5xx ↓</span><span>Tasa 5xx</span></div>
          </div>
          <ul className="ll-http-list">
            {ranking.rows.map((route) => (
              <li className="ll-http-rank-row" key={route.method + ' ' + route.path}>
                <RouteButton route={route} onClick={(event) => onOpen(route, '5xx', event.currentTarget)} />
                <dl>
                  <div><dt>Peticiones</dt><dd>{httpNumber.format(route.requests)}</dd></div>
                  <div><dt>4xx</dt><dd>{httpNumber.format(route.clientErrors)}</dd></div>
                  <div><dt>5xx</dt><dd className="ll-http-cell-error">{httpNumber.format(route.serverErrors)}</dd></div>
                  <div><dt>Tasa 5xx</dt><dd>{httpPercent.format(httpShare(route.serverErrors, route.requests))}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="ll-dash-muted">{total ? 'No hay rutas identificables en las respuestas 5xx de este archivo.' : 'No se registraron respuestas 5xx.'}</p>
      )}
    </section>
  );
}

export function HttpAccessNotFound({ overview, combined, total, onOpen }: {
  overview: HttpAccessOverview; combined: boolean; total: number; onOpen: OpenHttpRoute;
}) {
  const data = overview.referrers;
  const routes = overview.notFoundRoutes;
  return (
    <section className="ll-dash-panel ll-http-panel" aria-labelledby="ll-http-404">
      <div className="ll-dash-panel-heading ll-http-panel-heading"><div>
        <h2 id="ll-http-404">{combined ? 'Referentes de los 404' : 'Rutas con más 404'}</h2>
        <p>{combined ? 'Páginas de origen registradas, sin parámetros.' : 'Common no registra referentes. Se muestran las rutas que devolvieron 404.'}</p>
      </div><span className="ll-http-pill">{combined ? 'Solo Combined' : 'Common'}</span></div>
      {!total ? <p className="ll-dash-muted">No se registraron respuestas 404.</p> : combined ? (
        <>
          <ul className="ll-http-list ll-http-referrers">
            {data.kind === 'exact' && data.rows.map(({ label, count }) => (
              <li key={label}><code>{label}</code><strong>{httpNumber.format(count)}</strong></li>
            ))}
            {data.undeclared > 0 && <li><span>Sin referente declarado</span><strong>{httpNumber.format(data.undeclared)}</strong></li>}
            {data.unsupported > 0 && <li><span>Referente no agrupable</span><strong>{httpNumber.format(data.unsupported)}</strong></li>}
          </ul>
          {data.kind === 'limit' && <p className="ll-dash-muted">Hay demasiados referentes distintos para mostrar un ranking exacto.</p>}
          {data.combined404 < total && <p className="ll-http-coverage">
            {httpNumber.format(total - data.combined404)} respuestas 404 eran Common y no incluían el campo de referente.
          </p>}
        </>
      ) : routes.kind === 'limit' ? (
        <p className="ll-dash-muted">No hay un ranking exacto: se alcanzó el límite de rutas.</p>
      ) : routes.rows.length ? (
        <ul className="ll-http-list ll-http-referrers">
          {routes.rows.map((route) => <li key={route.method + ' ' + route.path}>
            <RouteButton route={route} onClick={(event) => onOpen(route, '404', event.currentTarget)} />
            <strong>{httpNumber.format(route.notFound)}</strong>
          </li>)}
        </ul>
      ) : <p className="ll-dash-muted">No hay rutas identificables en las respuestas 404.</p>}
    </section>
  );
}
