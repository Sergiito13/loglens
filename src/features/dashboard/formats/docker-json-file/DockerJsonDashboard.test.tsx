import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { dockerJsonSample } from '../../../../core/logs/parsers/fixtures/dockerJsonFixture';
it('renders stdout and stderr separately, with UTC and latest original line',async()=>{
  const file=new File([dockerJsonSample],'container-json.log');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for (const label of ['Docker JSON File','stdout','stderr','Multilínea','UTC','Últimos registros','Línea 2']) expect(html).toContain(label);
  expect(html).not.toContain('Últimos errores');
});
