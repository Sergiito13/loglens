import type {
  NginxSeverityAnalysis,
  NginxSeverityDetails,
} from '../../../../../core/logs/aggregation/nginxSeverity';
import { formatLogClock, spansLogDays } from './nginxSeverityClock';

const number = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
const colors = ['#e050a5', '#a97af3', '#6889eb', '#617294'];

interface Props {
  analysis: NginxSeverityAnalysis;
  details: NginxSeverityDetails;
  onOpenBackend: (backend: string, count: number, trigger: HTMLButtonElement) => void;
}

export function NginxSeverityActivity({ analysis, details, onOpenBackend }: Props) {
  const { firstTime, lastTime, backends } = details;
  const includeDate = spansLogDays(analysis.firstTime, analysis.lastTime);
  const rows = backends.status === 'exact' ? backends.top : [];
  const other = backends.status === 'exact' ? backends.other : 0;
  const segments = [...rows.map((row) => row.count), ...(other ? [other] : [])];

  return (
    <>
      <dl className="ll-nginx-severity-dates">
        <div><dt>Primera aparición</dt><dd>{formatLogClock(firstTime, includeDate)}</dd></div>
        <div><dt>Última aparición</dt><dd>{formatLogClock(lastTime, includeDate)}</dd></div>
      </dl>

      <section className="ll-nginx-backends" aria-label="Backends mencionados">
        <h3>Backends mencionados</h3>
        {backends.status === 'limit' ? (
          <p>Hay demasiados backends distintos para mostrar un ranking exacto.</p>
        ) : !rows.length ? (
          <p>No hay backends identificados en estos registros.</p>
        ) : (
          <>
            {segments.length > 1 && (
              <div className="ll-nginx-backends-track" aria-hidden="true">
                {segments.map((count, i) => <span key={i} style={{ flexGrow: count, background: colors[i] }} />)}
              </div>
            )}
            <ul>
              {rows.map(({ backend, count }, i) => (
                <li key={backend}>
                  <button type="button" className="ll-nginx-backend-row" title={backend}
                    onClick={(event) => onOpenBackend(backend, count, event.currentTarget)}>
                    <span className="ll-nginx-backend-dot" style={{ background: colors[i] }} />
                    <code>{backend}</code>
                    <strong>{number.format(count)}</strong>
                    <span aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
              {other > 0 && <li className="ll-nginx-backend-row is-static">
                <span className="ll-nginx-backend-dot" style={{ background: colors[3] }} />
                <span>Otros</span><strong>{number.format(other)}</strong>
              </li>}
            </ul>
          </>
        )}
        {backends.missing > 0 && <p className="ll-nginx-backends-missing">
          <span>Sin upstream identificado</span><strong>{number.format(backends.missing)}</strong>
        </p>}
      </section>
    </>
  );
}
