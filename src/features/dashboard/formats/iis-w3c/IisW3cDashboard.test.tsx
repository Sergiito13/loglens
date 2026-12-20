import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { iisSample } from '../../../../core/logs/parsers/fixtures/iisW3cFixture';

describe('IIS W3C dashboard', () => {
  it('shows IIS distinctions without reproducing queries or embedding the raw editor', async () => {
    const file = new File([iisSample], 'iis.log');
    const result = await processLogFile(file);
    const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
    for (const text of ['Peticiones', 'HTTP 4xx', 'HTTP 5xx', 'Latencia p95', '404.3', 'Restricción de tipo MIME',
      '503.2', 'Abrir en el editor', 'Rutas lentas']) expect(html).toContain(text);
    expect(html).not.toContain('do-not-export');
    expect(html).not.toContain('<dialog');
  });
  it('shows honest empty states when IIS did not record status or timing', async () => {
    const file = new File(['#Software: Microsoft Internet Information Services 10.0\n#Fields: date time cs-method cs-uri-stem\n2026-12-20 00:00:00 GET /'], 'iis.log');
    const result = await processLogFile(file);
    const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
    expect(html.match(/Sin datos/gu)).toHaveLength(3);
    expect(html).toContain('Peticiones sin estado HTTP registrado: 1');
    expect(html).toContain('No hay rutas con duración registrada.');
  });
});
