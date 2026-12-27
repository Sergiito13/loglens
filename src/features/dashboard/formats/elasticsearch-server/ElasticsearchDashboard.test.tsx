import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { elasticsearchLine } from '../../../../core/logs/parsers/fixtures/elasticsearchServerFixture';

it('renders native dashboard and report through the actual dashboard router', async () => {
  const file = new File([elasticsearchLine({ 'log.level': 'ERROR', 'error.type': 'DemoException' })], 'demo_server.json');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for (const label of ['Elasticsearch Server JSON','Clústeres','Nodos','Loggers','Tipos de excepción','DemoException','UTC','Línea 1','Generar informe']) expect(html).toContain(label);
});

it('exposes all native exact filters in the actual explorer toolbar', () => {
  const file = new File([elasticsearchLine()], 'demo_server.json');
  const html = renderToStaticMarkup(<LogExplorer file={file} formatId="elasticsearch-server-json" format="Elasticsearch" problem={null} totalRecords={1}
    initialFilters={{node:'node-demo'}} onBack={()=>{}}/>);
  for (const label of ['Clúster exacto','Nodo exacto','Logger exacto','Tipo de excepción exacto']) expect(html).toContain(label);
  expect(html).toContain('value="node-demo"');
});
