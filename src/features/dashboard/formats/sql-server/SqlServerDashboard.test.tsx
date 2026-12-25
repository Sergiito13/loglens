import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { sqlServerSample } from '../../../../core/logs/parsers/fixtures/sqlServerFixture';

it('renders SQL Server records, explicit severity, source hour and original error line', async () => {
  const file = new File([sqlServerSample], 'ERRORLOG');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['SQL Server ERRORLOG','Registros','Sin severidad','Procesos','Códigos','Severidades','Últimos errores','Línea 3']) expect(html).toContain(label);
  expect(html).not.toContain('Synthetic diagnostic detail');
});
