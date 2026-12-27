import type { CSSProperties } from 'react';
import { CADDY_LATENCY_BANDS, type CaddyAccessSummary } from '../../../../core/logs/analysis/caddyAccessSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { httpSeries, httpPercent, httpShare } from '../http-access/httpAccessPresentation';

import { caddyNumber, caddyLatency } from './caddyPresentation';

export type OpenCaddy = (filters: EditorFilterValues, trigger: HTMLButtonElement, line?: number) => void;

function BreakdownRow({ name, caption, count, total, color, onClick }: {
  name: string; caption: string; count: number; total: number; color: string;
  onClick: (trigger: HTMLButtonElement) => void;
}) {
  const share = httpShare(count, total);
  return <li><button type="button" className="ll-caddy-breakdown-row" disabled={count === 0}
    style={{ '--caddy-row-color': color } as CSSProperties}
    onClick={event => onClick(event.currentTarget)}>
    <strong>{name}</strong><span>{caption}<span className="ll-caddy-track" aria-hidden="true">
      <span style={{ width: (share * 100) + '%' }} /></span></span>
    <span className="ll-caddy-count"><strong>{caddyNumber.format(count)}</strong><small>{httpPercent.format(share)}</small></span>
  </button></li>;
}

export function CaddyResponseBreakdown({ summary, open }: { summary: CaddyAccessSummary; open: OpenCaddy }) {
  const total = summary.requests - summary.loggedNop;
  return <section className="ll-dash-panel" aria-label="Distribución de respuestas">
    <div className="ll-dash-panel-heading ll-http-panel-heading"><h2>Distribución de respuestas</h2>
      <span className="ll-http-pill">Archivo completo</span></div>
    {!total && <p className="ll-dash-muted">No hay respuestas HTTP registradas.</p>}
    <ul className="ll-caddy-breakdown">{httpSeries.filter(row => row.id !== '1xx' || summary.statusFamilies['1xx'] > 0)
      .map(row => <BreakdownRow key={row.id} name={row.id} caption={row.label} count={summary.statusFamilies[row.id]}
        total={total} color={row.color} onClick={trigger => open({ status: row.id }, trigger)} />)}</ul>
    {summary.loggedNop > 0 && <button className="ll-dash-new ll-caddy-nop" type="button"
      onClick={event => open({ status: 'nop' }, event.currentTarget)}>{caddyNumber.format(summary.loggedNop)} registros NOP con estado 0</button>}
  </section>;
}

export function CaddyLatencyBreakdown({ summary, open }: { summary: CaddyAccessSummary; open: OpenCaddy }) {
  const colors = ['#ae72ff', '#8198f5', '#ff9258', '#ff3186'];
  return <section className="ll-dash-panel ll-caddy-wide" aria-label="Distribución de latencia">
    <div className="ll-dash-panel-heading ll-http-panel-heading"><div><h2>Distribución de latencia</h2>
      <p>Solo peticiones con duración registrada</p></div><span className="ll-http-pill">{caddyNumber.format(summary.latencySamples)} muestras</span></div>
    {!summary.latencySamples ? <p className="ll-dash-muted">No hay duraciones válidas en el archivo.</p> :
      <ul className="ll-caddy-breakdown ll-caddy-latency">{CADDY_LATENCY_BANDS.map((band, index) =>
        <BreakdownRow key={band.id} name={band.label} caption={['Rápidas', 'Intermedias', 'Elevadas', 'Lentas'][index]}
          count={summary.latencyBands[band.id]} total={summary.latencySamples} color={colors[index]}
          onClick={trigger => open({ duration: band.id }, trigger)} />)}</ul>}
    {summary.requests > summary.latencySamples && <p className="ll-dash-muted">{caddyNumber.format(summary.requests - summary.latencySamples)} sin duración registrada.</p>}
  </section>;
}

export function CaddyHostRanking({ summary, open }: { summary: CaddyAccessSummary; open: OpenCaddy }) {
  return <section className="ll-dash-panel ll-caddy-wide" aria-label="Dominios afectados">
    <div className="ll-dash-panel-heading ll-http-panel-heading"><div><h2>Dominios afectados</h2>
      <p>Ordenados por errores 5xx, 4xx y volumen de tráfico.</p></div><span className="ll-http-pill">Por dominio</span></div>
    {!summary.hosts.length ? <p className="ll-dash-muted">No hay dominios registrados.</p> :
    <div className="ll-caddy-table-scroll"><table className="ll-caddy-table"><thead><tr>
      <th>Dominio</th><th>Peticiones</th><th>4xx</th><th>5xx</th><th>Tasa 5xx</th><th>p95</th>
    </tr></thead><tbody>{summary.hosts.map(row => <tr key={row.host}>
      <th scope="row"><button type="button" className="ll-caddy-link" onClick={event => open({ host: row.host }, event.currentTarget)}>{row.host} ↗</button></th>
      <td>{caddyNumber.format(row.requests)}</td><td><button type="button" className="ll-caddy-client ll-caddy-cell" disabled={!row.clientErrors}
        onClick={event => open({ host: row.host, status: '4xx' }, event.currentTarget)}>{caddyNumber.format(row.clientErrors)}</button></td>
      <td><button type="button" className="ll-caddy-server ll-caddy-cell" disabled={!row.serverErrors}
        onClick={event => open({ host: row.host, status: '5xx' }, event.currentTarget)}>{caddyNumber.format(row.serverErrors)}</button></td>
      <td>{httpPercent.format(httpShare(row.serverErrors, row.requests))}</td>
      <td><button type="button" className="ll-caddy-cell" disabled={!row.latencySamples}
        onClick={event => open({ host: row.host, duration: 'recorded' }, event.currentTarget)}>{caddyLatency(row.p95Ms)}</button></td>
    </tr>)}</tbody></table></div>}
    {summary.omittedHostRequests > 0 && <p className="ll-dash-muted">{caddyNumber.format(summary.omittedHostRequests)} peticiones fuera del límite de 128 dominios; las métricas globales sí las incluyen.</p>}
  </section>;
}

export function CaddySlowRoutes({ summary, open }: { summary: CaddyAccessSummary; open: OpenCaddy }) {
  return <section className="ll-dash-panel ll-caddy-wide" aria-label="Rutas lentas por dominio">
    <div className="ll-dash-panel-heading ll-http-panel-heading"><div><h2>Rutas lentas por dominio</h2>
      <p>Método y ruta, sin parámetros. p95 estimado; abre el filtro exacto y la petición más lenta.</p></div><span className="ll-http-pill">Orden: p95</span></div>
    {!summary.slowRoutes.length ? <p className="ll-dash-muted">No hay rutas con duración registrada.</p> :
      <div className="ll-caddy-table-scroll"><table className="ll-caddy-table"><thead><tr><th>Ruta</th><th>Dominio</th><th>Muestras</th><th>p95</th></tr></thead>
      <tbody>{summary.slowRoutes.map(route => <tr key={JSON.stringify([route.host, route.method, route.path])}>
        <th scope="row"><button type="button" className="ll-caddy-link"
          onClick={event => open({ host: route.host, method: route.method, path: route.path, duration: 'recorded' }, event.currentTarget, route.line)}>
          <small>{route.method}</small> {route.path} ↗</button></th><td>{route.host}</td><td>{caddyNumber.format(route.samples)}</td>
        <td><strong className={route.p95Ms > 1000 ? 'll-caddy-server' : ''}>{caddyLatency(route.p95Ms)}</strong></td>
      </tr>)}</tbody></table></div>}
    {summary.omittedRouteSamples > 0 && <p className="ll-dash-muted">{caddyNumber.format(summary.omittedRouteSamples)} muestras fuera del límite de 256 rutas; sí cuentan en el p95 global.</p>}
  </section>;
}