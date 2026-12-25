import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import type { TableSession } from '../../../../core/logs/processing/tableSession';
import { DashboardScreen } from '../../DashboardScreen';

const access = (route: string, status: number, variant = '') =>
  '192.0.2.5 - - [19/Dec/2026:08:15:00 +0000] "GET ' + route + ' HTTP/1.1" ' + status + ' 10' + variant;
async function render(lines: string[]) {
  const file = new File([lines.join('\n')], 'access.log');
  const result = await processLogFile(file);
  return renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as TableSession} onNewFile={() => undefined} />);
}

it('renders the four metrics, traffic chart and Combined references with a separate editor', async () => {
  const html = await render([access('/missing', 404, ' "https://example.test/help?key=private" "fixture"'), access('/api/checkout', 503, ' "-" "fixture"')]);
  expect(html.match(/class="ll-dash-metric /g)).toHaveLength(4);
  expect(html).toContain('Actividad HTTP');
  expect(html).toContain('Distribución de respuestas');
  expect(html).toContain('Rutas con más 5xx');
  expect(html).toContain('/api/checkout');
  expect(html).toContain('Referentes de los 404');
  expect(html).toContain('example.test/help');
  expect(html).not.toContain('key=private');
  expect(html).toContain('Abrir en el editor');
  expect(html).toContain('Generar informe');
  expect(html).not.toMatch(/<dialog|<table|ll-http-records/);
});

it('shows Common 404 routes instead of inventing referrers and reports no 5xx when absent', async () => {
  const html = await render([access('/missing', 404), access('/ok', 200)]);
  expect(html).toContain('Rutas con más 404');
  expect(html).toContain('/missing');
  expect(html).toContain('No se registraron respuestas 5xx.');
  expect(html).not.toContain('Referentes de los 404');
});

it('opens the first present family and shows only exact codes from the file', async () => {
  const html = await render([access('/ok', 200), access('/custom', 230), access('/next', 240), access('/last', 250), access('/failed', 503)]);
  expect(html).toContain('Archivo completo');
  const statusPanel = html.match(/<section[^>]*aria-labelledby="ll-http-status"[^>]*>(.*?)<\/section>/)?.[1];
  expect(statusPanel).toBeDefined();
  expect(statusPanel).not.toMatch(/Elige una familia|↗/);
  expect(statusPanel).toContain('Abrir respuestas 2xx en el editor');
  expect(html).toContain('aria-expanded="true" aria-controls="ll-http-codes-2xx"');
  expect(html).toContain('aria-expanded="false" aria-controls="ll-http-codes-5xx"');
  for (const code of [200, 230, 240, 250]) expect(html).toContain('Abrir HTTP ' + code + ' en el editor');
  expect(html).not.toContain('Abrir HTTP 201 en el editor');
  expect(html).not.toContain('Abrir HTTP 503 en el editor');
  expect(html).toContain('ll-http-side');
});

it('opens 4xx first when the file has no success responses', async () => {
  const html = await render([access('/missing', 404), access('/failed', 503)]);
  expect(html).toContain('aria-expanded="true" aria-controls="ll-http-codes-4xx"');
  expect(html).not.toContain('ll-http-codes-2xx');
});
