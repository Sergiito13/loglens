import { iisCodeKey, iisCodeLabel } from '../../../../core/editor/adapters/iisW3c.adapter';
import type { IisW3cSummary } from '../../../../core/logs/analysis/iisW3cSummary';
import { httpNumber } from '../http-access/httpAccessPresentation';

const descriptions: Readonly<Record<string, string>> = {
  '404.0': 'No encontrado',
  '404.3': 'Restricción de tipo MIME',
  '503.0': 'Grupo de aplicaciones no disponible',
};

export function IisW3cCodes({ summary, open }: {
  summary: IisW3cSummary;
  open: (code: string, trigger: HTMLButtonElement) => void;
}) {
  return <section className="ll-dash-panel ll-iis-panel ll-iis-codes" aria-label="Estados y subestados de IIS">
    <div className="ll-dash-panel-heading"><div><h2>Estados y subestados</h2>
      <p>Errores 4xx y 5xx del archivo completo.</p></div></div>
    {!summary.errorCodes.length ? <p className="ll-dash-muted">No hay errores HTTP registrados.</p> :
      <ol className="ll-iis-list ll-iis-code-list">{summary.errorCodes.map(({ status, substatus, count }) => {
        const key = iisCodeKey(status, substatus);
        const title = descriptions[key] ?? (substatus === null ? 'Subestado no registrado' : 'Subestado registrado');
        return <li key={key}><button type="button" className="ll-iis-row" onClick={e => open(key, e.currentTarget)}>
          <div><code className={status >= 500 ? 'll-iis-5xx' : 'll-iis-4xx'}>{iisCodeLabel(status, substatus)}</code>
            <small>{title}</small></div>
          <strong>{httpNumber.format(count)}</strong><span aria-hidden="true">→</span>
        </button></li>;
      })}</ol>}
    {summary.omittedCodes > 0 && <p className="ll-dash-muted">{httpNumber.format(summary.omittedCodes)} errores en combinaciones fuera del límite del desglose.</p>}
  </section>;
}

export function IisW3cSlowRoutes({ summary, open }: {
  summary: IisW3cSummary;
  open: (line: number, trigger: HTMLButtonElement) => void;
}) {
  return <section className="ll-dash-panel ll-iis-panel ll-iis-routes" aria-label="Rutas lentas de IIS">
    <div className="ll-dash-panel-heading"><div><h2>Rutas lentas</h2>
      <p>p95 estimado según el tiempo registrado por IIS, en milisegundos.</p></div></div>
    {summary.slowRoutes.length === 0 ? <p className="ll-dash-muted">No hay rutas con duración registrada.</p> :
      <ol className="ll-iis-list">{summary.slowRoutes.map(({ method, path, line, samples, p95Ms }) =>
        <li key={JSON.stringify([method, path])}>
          <button type="button" className="ll-iis-row" title="Abrir la petición más lenta de esta ruta"
            onClick={event => open(line, event.currentTarget)}>
            <div className="ll-iis-route"><code>{method}</code><span>{path}</span></div>
            <div className="ll-iis-duration"><strong>{httpNumber.format(p95Ms)} ms</strong><small>{httpNumber.format(samples)} {samples === 1 ? 'muestra' : 'muestras'}</small></div>
            <span aria-hidden="true">→</span>
          </button>
        </li>)}</ol>}
    {summary.omittedRoutes > 0 && <p className="ll-dash-muted">{httpNumber.format(summary.omittedRoutes)} muestras de rutas fuera del ranking; sí cuentan en el p95 global.</p>}
  </section>;
}
