import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { criSample } from '../../../../core/logs/parsers/fixtures/criFixture';
it('renders physical and assembled counts, UTC and first source line',async()=>{
  const file=new File([criSample],'container.log');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const label of ['Kubernetes CRI Logs','Líneas físicas','Mensajes finalizados','Reagrupados','Incompletos','UTC','first second','Línea 1–3'])expect(html).toContain(label);
  expect(html).not.toContain('Últimos errores');
});
