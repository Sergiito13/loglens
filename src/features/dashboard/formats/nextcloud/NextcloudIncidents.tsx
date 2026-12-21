import { nextcloudGroupKey } from '../../../../core/editor/adapters/nextcloud.adapter';
import type { NextcloudSummary } from '../../../../core/logs/analysis/nextcloudSummary';

const number = new Intl.NumberFormat('es-ES');

export function NextcloudIncidents({ summary, open }: {
  summary: NextcloudSummary;
  open: (group: string, line: number, button: HTMLButtonElement) => void;
}) {
  return <section className="ll-dash-panel" aria-label="Excepciones por app">
    <div className="ll-dash-panel-heading"><div><h2>Qué está fallando</h2>
      <p>Excepciones repetidas, agrupadas por aplicación y clase.</p>
    </div></div>
    {summary.groups.length ? <ol className="ll-nextcloud-incidents">{summary.groups.map(({ app, exception, count, firstLine }) => {
      const key = nextcloudGroupKey(app, exception);
      return <li key={key}><button className="ll-nextcloud-incident" type="button" onClick={e => open(key, firstLine, e.currentTarget)}>
        <span><small>{app ?? 'Sin aplicación identificada'}</small><code>{exception}</code></span>
        <strong aria-label={number.format(count) + ' eventos'}>{number.format(count)}</strong>
      </button></li>;
    })}</ol> : <p className="ll-dash-muted">No se registraron excepciones con clase identificable.</p>}
    {summary.omittedExceptions > 0 && <p className="ll-dash-muted">
      {number.format(summary.omittedExceptions)} avisos o errores con excepción fuera del ranking; incluidos en los totales.
    </p>}
  </section>;
}
