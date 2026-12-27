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
    'TypeError', 'Línea 2', '/srv/demo/app.php', '2 eventos sin zona resuelta', '1 eventos con traza', 'Generar informe']) expect(html).toContain(label);
});

