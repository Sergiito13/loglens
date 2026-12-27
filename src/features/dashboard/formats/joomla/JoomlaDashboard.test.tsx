import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { joomlaSample } from '../../../../core/logs/parsers/fixtures/joomlaFixture';

it('renders structured Joomla metrics, categories, UTC activity and recent error lines', async () => {
  const file = new File([joomlaSample], 'error.php');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['Joomla', 'Eventos', 'Avisos', 'Errores', 'Otros', 'Categorías', 'Prioridades', 'UTC', 'Últimos errores', 'Mensajes de incidencia', 'Incidencias de la aplicación', 'Ver Eventos', 'Ver Errores', 'Generar informe', 'Synthetic alert', 'Línea 10']) expect(html).toContain(label);
  expect(html).not.toContain('Synthetic error word, no error');
  expect(html.match(/class="ll-dash-metric\b/gu)).toHaveLength(4);
});
