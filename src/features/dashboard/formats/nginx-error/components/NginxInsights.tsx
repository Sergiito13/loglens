import { useId, useRef, useState } from 'react';
import { NGINX_PROBLEM_PATTERNS, type NginxProblemSummary } from '../../../../../core/logs/analysis/nginxProblemPatterns';
import type { NginxRouteSummary } from '../../../../../core/logs/analysis/nginxRoutes';
import type { LogProcessingResult } from '../../../../../core/logs/processing/types';
import { NginxFrequentErrors } from './NginxFrequentErrors';
import { NginxProblemDialog } from './NginxProblemDialog';

const tabs = ['Problemas frecuentes', 'Rutas con más errores'] as const;
const nf = new Intl.NumberFormat('es-ES');

interface Props {
  result: LogProcessingResult;
  onExploreProblem: (problem: NginxProblemSummary) => void;
  onExploreRoute: (route: NginxRouteSummary, trigger: HTMLButtonElement | null) => void;
}

export function NginxInsights({ result, onExploreProblem, onExploreRoute }: Props) {
  const id = useId();
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<NginxRouteSummary | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const ranking = result.nginxRoutes;

  return (
    <section className="ll-nginx-frequent ll-nginx-insights">
      <div role="tablist" aria-label="Diagnóstico de Nginx" className="ll-nginx-insights-tabs">
        {tabs.map((tab, index) => (
          <button
            key={tab}
            id={id + '-tab-' + index}
            type="button"
            role="tab"
            aria-selected={active === index}
            aria-controls={id + '-panel-' + index}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event) => {
              const { key } = event;
              if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
              event.preventDefault();
              const next = key === 'Home' ? 0 : key === 'End' ? 1 : 1 - index;
              setActive(next);
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
            }}
          >{tab}</button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab}
          id={id + '-panel-' + index}
          role="tabpanel"
          aria-labelledby={id + '-tab-' + index}
          tabIndex={0}
          hidden={active !== index}
          className="ll-dash-panel ll-nginx-insights-content"
        >
          {index === 0 ? <NginxFrequentErrors result={result} onExplore={onExploreProblem} /> : (
            <>
              <div className="ll-dash-panel-heading">
                <div><h2>{tab}</h2><p>Registros de error y críticos del archivo completo, por método HTTP y ruta.</p></div>
              </div>
              {ranking?.status === 'exact' && ranking.routes.length > 0 ? (
                <div className="ll-nginx-frequent-list">
                  {ranking.routes.map((route) => (
                    <button
                      key={route.method + ' ' + route.path}
                      type="button"
                      className="ll-nginx-frequent-item"
                      aria-haspopup="dialog"
                      aria-label={route.method + ' ' + route.path + ': ' + nf.format(route.count) + ' registros'}
                      onClick={(event) => { trigger.current = event.currentTarget; setSelected(route); }}
                    >
                      <code>{route.method} {route.path}</code>
                      <strong>{nf.format(route.count)}</strong>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="ll-dash-muted">
                  {ranking?.status === 'limit'
                    ? 'El archivo supera el límite para calcular un ranking exacto. No se muestran resultados parciales.'
                    : !ranking ? 'El ranking de rutas no está disponible para este análisis.'
                    : 'No se encontraron solicitudes HTTP válidas en los registros de error o críticos.'}
                </p>
              )}
              {selected && (
                <NginxProblemDialog
                  route={selected}
                  patterns={selected.patterns.slice(0, 3).map(({ id, count }) => ({
                    label: NGINX_PROBLEM_PATTERNS.find((pattern) => pattern.id === id)?.label ?? id,
                    count,
                  }))}
                  onClose={() => {
                    setSelected(null);
                    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
                  }}
                  onExplore={() => { setSelected(null); onExploreRoute(selected, trigger.current); }}
                />
              )}
            </>
          )}
        </div>
      ))}
    </section>
  );
}
