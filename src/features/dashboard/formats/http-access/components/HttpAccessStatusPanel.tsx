import { useState } from 'react';
import type { CSSProperties } from 'react';
import httpCodes from './httpStatusLabels';
import type { HttpStatusFamilies, HttpStatusFamily } from '../../../../../core/logs/analysis/httpAccessOverview';
import { httpNumber, httpPercent, httpSeries, httpShare } from '../httpAccessPresentation';

interface Props {
  counts: HttpStatusFamilies;
  exactCounts: Partial<Record<number, number>>;
  requests: number;
  onOpen: (status: HttpStatusFamily | number, trigger: HTMLButtonElement) => void;
}

export function HttpAccessStatusPanel({ counts, exactCounts, requests, onOpen }: Props) {
  const available = httpSeries.filter(({ id }) => counts[id] > 0);
  const [expanded, setExpanded] = useState<HttpStatusFamily | null>(() => available[0]?.id ?? null);
  const codes = Object.entries(exactCounts).flatMap(([code, count]) => count ? [{ code: Number(code), count }] : []);
  codes.sort((a, b) => b.count - a.count || a.code - b.code);

  return (
    <section className="ll-dash-panel ll-http-panel ll-http-status-panel" aria-labelledby="ll-http-status">
      <div className="ll-dash-panel-heading ll-http-panel-heading">
        <div><h2 id="ll-http-status">Distribución de respuestas</h2>
          <p>Elige una familia para ver sus códigos HTTP.</p></div>
        <span className="ll-http-pill">Archivo completo</span>
      </div>
      {available.length === 0 && <p className="ll-dash-muted">No hay respuestas HTTP registradas.</p>}
      <ul className="ll-http-status-list">
        {available.map(({ id, label, color }) => {
          const count = counts[id];
          const share = httpShare(count, requests);
          const open = expanded === id;
          const rows = codes.filter(({ code }) => Math.floor(code / 100) === Number(id[0]));
          return <li key={id} className={open ? 'll-http-status-group is-open' : 'll-http-status-group'}
            style={{ '--http-status-color': color } as CSSProperties}>
            <button type="button" className="ll-http-status-row" aria-expanded={open} aria-controls={'ll-http-codes-' + id}
              onClick={() => setExpanded(open ? null : id)}>
              <span className="ll-http-status-name">{id}</span>
              <span className="ll-http-status-caption">{label}
                <span className="ll-http-status-track" aria-hidden="true"><span style={{ width: (share * 100) + '%' }} /></span>
              </span>
              <span className="ll-http-status-value"><strong>{httpNumber.format(count)}</strong><small>{httpPercent.format(share)}</small></span>
              <svg className="ll-http-status-chevron" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
            <div className="ll-http-status-detail" id={'ll-http-codes-' + id} hidden={!open}>
              {open && <>
                <div className="ll-http-code-heading"><span>{rows.length === 1 ? "1 código HTTP" : httpNumber.format(rows.length) + " códigos HTTP"}</span>
                  <button type="button" onClick={e => onOpen(id, e.currentTarget)}>Ver todos los {id} <span aria-hidden="true">↗</span></button>
                </div>
                <ul className="ll-http-code-list" aria-label={'Códigos de ' + id}>
                  {rows.map(({ code, count: codeCount }) =>
                    <li key={code}><button type="button" className="ll-http-code-row"
                      aria-label={'Abrir HTTP ' + code + ' en el editor, ' + httpNumber.format(codeCount) + ' registros'}
                      onClick={event => onOpen(code, event.currentTarget)}>
                      <code>{code}</code><span>{httpCodes[code] ?? 'Registrado en el archivo'}</span>
                      <strong>{httpNumber.format(codeCount)}</strong><span aria-hidden="true">↗</span>
                    </button></li>)}
                </ul>
              </>}
            </div>
          </li>;
        })}
      </ul>
    </section>
  );
}
