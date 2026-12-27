import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { caddyRow } from '../../../../core/logs/parsers/fixtures/caddyAccessFixture';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';

describe('Caddy Dashboard', () => {
  it('renders shared layout, four metrics, timeline and routes without exposing query values', async () => {
    const file = new File([caddyRow({ status: 503,
      request: { host: 'shop.example', method: 'GET', uri: '/checkout?token=synthetic-secret' } })], 'caddy.ndjson');
    const result = await processLogFile(file);
    const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
    for (const label of ['Caddy Access Log (JSON)', 'Peticiones', 'HTTP 4xx', 'HTTP 5xx', 'Latencia p95',
      'Actividad HTTP', 'Rutas lentas por dominio', 'Dominios afectados', 'Distribución de latencia', 'Distribución de respuestas', 'Generar informe', 'shop.example', 'Abrir en el editor']) expect(html).toContain(label);
    expect(html).not.toContain('synthetic-secret');
    expect(html).not.toContain('ll-editor__');
  });

  it('shows no duration when none is present and does not invent an HTTP response for NOP', async () => {
    const file = new File([caddyRow({ status: 0, msg: 'NOP', duration: undefined })], 'caddy.log');
    const result = await processLogFile(file);
    const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
    expect(html).toContain('Sin datos');
    expect(html).toContain('registros NOP con estado 0');
    expect(html).toMatch(/Ver HTTP 5xx en el editor[^>]+disabled/);
  });
});
