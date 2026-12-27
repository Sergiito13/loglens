import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { cloudTrailSample } from '../../../../core/logs/parsers/fixtures/cloudTrailFixture';

it('renders CloudTrail dashboard via the supported entry point without identity details', async () => {
  const file = new File([cloudTrailSample], 'cloudtrail.json');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['AWS CloudTrail (JSON)', 'Errores explícitos', 'Tipos de identidad', 'SampleDenied', 'UTC', 'Servicio exacto', 'Generar informe']) expect(html).toContain(label);
  expect(html).not.toContain('private-test-');
});

