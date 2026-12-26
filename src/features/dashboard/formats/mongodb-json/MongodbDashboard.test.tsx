import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { mongodbSample } from '../../../../core/logs/parsers/fixtures/mongodbJsonFixture';

it('renders native diagnostics, component and slow-query navigation and common report',async()=>{
  const file=new File([mongodbSample],'mongo.log');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const label of ['MongoDB / JSON log','Componentes','Contextos','Consultas lentas observadas','demo.orders','P95 estimado','UTC','Línea 10','Generar informe']) expect(html).toContain(label);
});

it('exposes all MongoDB text filters in the actual explorer entry point',()=>{
  const file=new File([mongodbSample],'mongo.log');
  const html=renderToStaticMarkup(<LogExplorer file={file} formatId="mongodb-json" format="MongoDB" problem={null} totalRecords={8} initialFilters={{context:'conn1'}} onBack={()=>{}}/>);
  for(const label of ['Componente exacto','Contexto exacto','Namespace exacto','ID de evento exacto','Filtrar consultas']) expect(html).toContain(label);
  expect(html).toContain('value="conn1"');
});
