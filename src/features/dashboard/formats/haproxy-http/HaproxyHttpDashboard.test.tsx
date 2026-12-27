import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { haproxyRows } from '../../../../core/logs/parsers/fixtures/haproxyHttpFixture';

it('renders native HAProxy diagnostics from detected file, preserving source clock and exact lines', async () => {
  const file = new File([haproxyRows.join('\n')], 'haproxy.log');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['HAProxy HTTP', 'Tiempos por fase', 'Cola Tw', 'HTTP 4xx', 'HTTP 5xx', 'web/srv2',
    'Estados de terminación', 'sH--', 'Hora del servidor (sin zona horaria)', 'Línea 2']) expect(html).toContain(label);
  expect(html).toContain('Generar informe');
});
