import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { redisRows } from '../../../../core/logs/parsers/fixtures/redisServerFixture';

it('renders Redis dashboard from detected input, labels wall clock and original warning line', async () => {
  const file = new File([redisRows.join('\n')], 'redis.log');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['Redis Server', 'Avisos', 'Roles del servidor', 'Procesos (PID)', 'Hora del servidor (sin zona horaria)', 'Últimos avisos', 'Línea 3', 'S · Réplica']) expect(html).toContain(label);
  expect(html).not.toContain('Sin severidad');
  expect(html).not.toContain('Error word in notice remains notice');
});
