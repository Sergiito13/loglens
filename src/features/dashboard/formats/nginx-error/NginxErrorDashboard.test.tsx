import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import type { TableSession } from '../../../../core/logs/processing/tableSession';
import { DashboardScreen } from '../../DashboardScreen';

it('keeps Nginx Error analysis and a separate editor entry point without the record table', async () => {
  const file = new File([
    '2026/12/19 16:00:00 [error] 12#0: *1 upstream timed out, request: "GET /status HTTP/1.1", upstream: "http://127.0.0.1:8080/status"\n',
    '2026/12/19 16:00:01 [crit] 12#0: *2 failed to connect\n',
    '2026/12/19 16:00:02 [warn] 12#0: warning\n',
  ], 'error.log');
  const result = await processLogFile(file);
  const markup = renderToStaticMarkup(
    <DashboardScreen file={file} result={result} session={{} as TableSession} onNewFile={() => undefined} />,
  );

  expect(markup).toContain('Nginx Error Log');
  expect(markup.match(/class="ll-dash-metric /g)).toHaveLength(4);
  expect(markup).toContain('ll-nginx-timeline');
  expect(markup).toContain('ll-nginx-severity-layout');
  expect(markup).toContain('ll-nginx-insights');
  const header = markup.slice(markup.indexOf('<header'), markup.indexOf('</header>'));
  expect(header).toContain('Abrir en el editor');
  expect(header).toContain('Importar otro archivo');
  expect(header).toContain('Generar informe');
  expect(markup.match(/Abrir en el editor/g)).toHaveLength(1);
  expect(markup).not.toContain('ll-nginx-records');
  expect(markup).not.toContain('<table');
  expect(markup).not.toContain('<dialog');
});
