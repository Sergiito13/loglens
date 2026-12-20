import { laravelTriage } from '../../../../core/logs/analysis/laravelTriage';
import type { LaravelExceptionGroup } from '../../../../core/logs/analysis/laravelExceptionRanking';
import { laravelExceptionKey } from '../../../../core/logs/parsers/laravelException';
import type { LaravelExceptionScope } from '../../../../core/editor/types';

const number = new Intl.NumberFormat('es-ES');

type Props = {
  groups: LaravelExceptionGroup[];
  omittedEvents: number;
  onOpen: (scope: LaravelExceptionScope, trigger: HTMLButtonElement) => void;
};

export function LaravelTriagePanel({ groups, omittedEvents, onOpen }: Props) {
  const findings = laravelTriage(groups);
  return (
    <section className="ll-dash-panel ll-laravel-triage" aria-labelledby="ll-laravel-triage">
      <div className="ll-dash-panel-heading">
        <div>
          <h2 id="ll-laravel-triage">Por dónde empezar</h2>
          <p>Primero las excepciones con avisos críticos, luego los errores más repetidos.{omittedEvents ? ' La clasificación es parcial.' : ''}</p>
        </div>
      </div>
      {findings.length === 0 ? (
        <p className="ll-dash-empty">No se identificaron excepciones con nivel ERROR o superior. Revisa la actividad o abre el archivo completo en el editor.</p>
      ) : (
        <ol className="ll-laravel-findings">
          {findings.map(({ group, area, check, origin, sample, errors, critical }, index) => (
            <li key={laravelExceptionKey(group)} className="ll-laravel-finding">
              <div className="ll-laravel-finding-top">
                <span className="ll-laravel-finding-area"><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span> {area}</span>
                <span className={critical ? 'll-laravel-finding-critical' : ''}>
                  {critical > 0 && `${number.format(critical)} ${critical === 1 ? 'crítico' : 'críticos'}`}
                  {critical > 0 && errors > 0 && ' · '}
                  {errors > 0 && `${number.format(errors)} ${errors === 1 ? 'error' : 'errores'}`}
                </span>
              </div>
              <h3 title={group.exceptionClass}>{group.exceptionClass.split('\\').at(-1)}</h3>
              <dl className="ll-laravel-finding-location">
                <div>
                  <dt>{origin?.label ?? 'Ubicación registrada'}</dt>
                  <dd>{origin ? <code title={origin.fullPath}>{origin.text}</code> : 'No consta'}</dd>
                </div>
                {sample && <div>
                  <dt>Ejemplo en la traza</dt>
                  <dd><code title={sample.fullPath}>{sample.text}</code></dd>
                </div>}
              </dl>
              <p>{check}</p>
              <button type="button" className="ll-dash-new" onClick={(event) => onOpen({
                exceptionClass: group.exceptionClass, location: group.location,
              }, event.currentTarget)}>Abrir excepción</button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
