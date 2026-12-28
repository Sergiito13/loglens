import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { phpErrorRows } from '../../../../core/logs/parsers/fixtures/phpErrorFixture';

it('renders native PHP diagnostics with UTC-only activity, sources, explicit severity and original line', async () => {
  const file = new File([phpErrorRows.join('\n')], 'php-error.log');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['PHP Error Log', 'Deprecated', 'Archivos de origen', 'Clases de excepción',
    'TypeError', 'Línea 2', '/srv/demo/app.php', 'Generar informe']) expect(html).toContain(label);
  expect(html).toContain('<code>Eventos sin zona resuelta</code><strong>2 &gt;</strong>');
  expect(html).toContain('<code>Eventos con traza</code><strong>1 &gt;</strong>');
});
