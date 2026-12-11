import { useEffect, useState } from 'react';
import { HTTP_ACCESS_METHODS } from '../../../../core/logs/parsers/httpAccess.parser';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { httpStatusFamily, type HttpAccessSummary } from '../../../../core/logs/analysis/httpAccessSummary';
import type { HttpAccessQuery } from '../../../../core/logs/processing/httpAccessTableQuery';
import type { TableResponse } from '../../../../core/logs/processing/tableSession';
import { PAGE_SIZE } from '../../../../core/logs/processing/tableIndex';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './HttpAccessDashboard.css';

const number = new Intl.NumberFormat('es-ES');
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' });
const families = [
  ['1xx', 'Información'], ['2xx', 'Correctas'], ['3xx', 'Redirecciones'],
  ['4xx', 'Errores de cliente'], ['5xx', 'Errores de servidor'],
] as const;
const initialQuery: HttpAccessQuery = { text: '' };
const bytes = (value: unknown) => typeof value === 'number' ? number.format(value) : '—';

type Props = DashboardProps & { summary: HttpAccessSummary };
type PageState = { query: HttpAccessQuery; page: number; response: TableResponse };

export function HttpAccessDashboard({ file, result, summary, session, onNewFile }: Props) {
  const [editor, setEditor] = useState<{ line?: number; trigger: HTMLButtonElement }>();
  const [query, setQuery] = useState(initialQuery);
  const [input, setInput] = useState('');
  const [page, setPage] = useState(0);
  const [loaded, setLoaded] = useState<PageState>();
  useEffect(() => session.queryAccess(query, page, (response) => setLoaded({ query, page, response })),
    [session, query, page]);

  const actual = loaded?.query === query && loaded.page === page ? loaded.response : undefined;
  const total = actual?.total ?? 0;
  const last = Math.min((page + 1) * PAGE_SIZE, total);
  const codes = Object.keys(summary.statusCounts).map(Number).sort((a, b) => a - b);
  const variant = summary.variants.common && summary.variants.combined ? 'Common + Combined'
    : summary.variants.combined ? 'Combined' : 'Common';
  const refine = (next: HttpAccessQuery) => { setPage(0); setQuery(next); };
  const percentage = (value: number) => summary.requests ? value / summary.requests * 100 : 0;
  const openFilteredTable = (next: HttpAccessQuery) => {
    setInput(next.text);
    refine(next);
    document.getElementById('ll-http-records-title')?.focus();
  };
  return <><DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div>
        <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>
        <h1>HTTP Access</h1>
        <p>Peticiones, respuestas y rutas del archivo completo.</p>
      </div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong>
        <span>{formatFileSize(file.size)} · {variant}</span>
        <span>{number.format(result.invalidLines)} líneas sin interpretar</span>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen HTTP">
      <MetricCard label="Peticiones registradas" value={summary.requests} detail="Archivo completo" icon="file" tone="violet" />
      <MetricCard label="Respuestas correctas" value={summary.statusFamilies['2xx']} detail="HTTP 2xx" icon="file" tone="purple" />
      <MetricCard label="Errores de cliente" value={summary.statusFamilies['4xx']} detail="HTTP 4xx" icon="warning" tone="orange" />
      <MetricCard label="Errores de servidor" value={summary.statusFamilies['5xx']} detail="HTTP 5xx" icon="error" tone="pink" />
    </section>
    {summary.firstTime !== null && summary.lastTime !== null &&
      <p className="ll-http-period">{date.format(summary.firstTime)} → {date.format(summary.lastTime)} UTC</p>}
    <div className="ll-http-grid">
      <section className="ll-dash-panel" aria-labelledby="ll-http-status">
        <div className="ll-dash-panel-heading"><div><h2 id="ll-http-status">Distribución de respuestas</h2>
          <p>Selecciona una familia para ver sus peticiones.</p></div></div>
        <ul className="ll-http-list">
          {families.map(([family, label]) => {
            const count = summary.statusFamilies[family];
            return <li key={family}>
              <button type="button" className="ll-http-stat" aria-pressed={query.status === family}
                disabled={!count} onClick={() => openFilteredTable({ text: '', status: query.status === family ? undefined : family })}>
                <span className="ll-http-stat-label"><b className={`ll-http-code ll-http-code--${family}`}>{family}</b> {label}</span>
                <span className={`ll-http-track ll-http-track--${family}`} aria-hidden="true"><i style={{ width: `${percentage(count)}%` }} /></span>
                <strong>{number.format(count)}</strong>
              </button>
            </li>;
          })}
        </ul>
      </section>
      <section className="ll-dash-panel" aria-labelledby="ll-http-routes">
        <div className="ll-dash-panel-heading"><div><h2 id="ll-http-routes">Rutas más solicitadas</h2>
          <p>Peticiones por ruta, sin parámetros de consulta.</p></div></div>
        {summary.routes.kind === 'limit' ? <p className="ll-http-empty">Hay demasiadas rutas distintas o una ruta supera el límite de longitud. No se muestra un ranking parcial.</p>
          : !summary.routes.routes.length ? <p className="ll-http-empty">No se encontraron rutas comparables en este archivo.</p>
          : <ul className="ll-http-list">
            {summary.routes.routes.map(({ path, count }) => <li key={path}>
              <button type="button" className="ll-http-stat ll-http-route" aria-pressed={query.path === path}
                onClick={() => openFilteredTable({ text: '', path: query.path === path ? undefined : path })}>
                <code>{path}</code><strong>{number.format(count)}</strong>
              </button>
            </li>)}
          </ul>}
      </section>
    </div>
    <section className="ll-dash-panel ll-http-records" aria-labelledby="ll-http-records-title">
      <div className="ll-dash-panel-heading"><div><h2 id="ll-http-records-title" tabIndex={-1}>Peticiones del archivo</h2>
        <p>Busca o filtra sobre todo el archivo, no solo sobre esta página.</p></div>
        <button type="button" className="ll-http-open-editor" onClick={(event) => setEditor({ trigger: event.currentTarget })}>Abrir en el editor</button>
      </div>
      <form className="ll-http-toolbar" onSubmit={(event) => { event.preventDefault(); refine({ ...query, text: input }); }}>
        <label><span>Buscar</span><input type="search" value={input} placeholder="IP, ruta o User-Agent"
          onChange={(event) => setInput(event.target.value)} /></label>
        <button type="submit">Buscar</button>
        <label><span>Método</span><select value={query.method ?? ''} onChange={(event) => refine({ ...query, method: event.target.value || undefined })}>
          <option value="">Todos</option>{HTTP_ACCESS_METHODS.map((method) => <option key={method}>{method}</option>)}
        </select></label>
        <label><span>Código HTTP</span><select value={query.status ?? ''} onChange={(event) => {
          const value = event.target.value;
          const family = families.find(([key]) => key === value)?.[0];
          refine({ ...query, status: family ?? (value ? Number(value) : undefined) });
        }}>
          <option value="">Todos</option>{families.map(([family]) => <option key={family}>{family}</option>)}
          {codes.map((code) => <option key={code}>{code}</option>)}
        </select></label>
        {(input || query.text || query.method || query.path || query.status !== undefined) &&
          <button type="button" onClick={() => { setInput(''); refine(initialQuery); }}>Limpiar filtros</button>}
      </form>
      {query.path && <div className="ll-http-active">Ruta: <code>{query.path}</code>
        <button type="button" aria-label="Quitar filtro de ruta" onClick={() => refine({ ...query, path: undefined })}>×</button></div>}
      <div className="ll-http-scroll" aria-label="Registros HTTP" tabIndex={0} aria-busy={!actual}>
        <table className="ll-http-table">
          <thead><tr>{['Línea', 'Fecha y hora (UTC)', 'Cliente', 'Método', 'Solicitud', 'HTTP', 'Bytes'].map((head) => <th key={head} scope="col">{head}</th>)}</tr></thead>
          <tbody>{actual?.rows?.map((row) => {
            const { client, method, target, request, status, bytes: size } = row.metadata;
            return <tr key={row.lineNumber}>
              <td><button type="button" className="ll-http-open-line" aria-label={`Abrir línea ${row.lineNumber} en el editor`}
                onClick={(event) => setEditor({ line: row.lineNumber, trigger: event.currentTarget })}>{number.format(row.lineNumber)}</button></td><td>{row.timestamp ? date.format(Date.parse(row.timestamp)) : '—'}</td>
              <td><code>{String(client ?? '—')}</code></td><td>{String(method ?? '—')}</td>
              <td className="ll-http-target"><code>{String(target ?? request ?? '—')}</code></td>
              <td>{typeof status === 'number' && <b className={`ll-http-code ll-http-code--${httpStatusFamily(status)}`}>{status}</b>}</td>
              <td>{bytes(size)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {actual?.error && <p className="ll-http-empty" role="alert">{actual.error}</p>}
      <div className="ll-http-pager">
        <span role="status">{!actual ? 'Consultando el archivo…'
          : actual.error ? 'No se pudieron cargar las peticiones.'
          : total ? `${number.format(page * PAGE_SIZE + 1)}–${number.format(last)} de ${number.format(total)} peticiones`
          : 'No hay peticiones con estos filtros.'}</span>
        <div>
          <button type="button" disabled={!actual || page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
          <button type="button" disabled={!actual || last >= total} onClick={() => setPage(page + 1)}>Siguiente</button>
        </div>
      </div>
    </section>
  </DashboardLayout>
    {editor && <LogExplorer file={file} formatId={result.format} format="HTTP Access" problem={null}
      initialLine={editor.line} totalRecords={result.parsedLines}
      filterOptions={{ status: new Set([...families.map(([family]) => family), ...codes.map(String)]) }}
      onBack={() => {
        setEditor(undefined);
        requestAnimationFrame(() => editor.trigger.focus({ preventScroll: true }));
      }} />}
  </>;
}
