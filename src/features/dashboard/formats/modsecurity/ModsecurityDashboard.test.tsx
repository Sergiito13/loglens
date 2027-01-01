import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { LogExplorer } from '../../../explorer/LogExplorer';
import sample from '../../../../../docs/examples/modsecurity-v3-audit-demo.json?raw';

it('renders dedicated audit dashboard with observed facts and existing report entry point',async()=>{
  const file=new File([sample],'modsec.json');
  const result=await processLogFile(file);
  expect(result.parsedLines).toBe(30);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const label of ['ModSecurity v3 Audit JSON','Con mensajes de regla','Interrupciones explícitas','Severidad nativa','ID de regla','Estados HTTP','Línea 30','Generar informe','no demuestran'])expect(html).toContain(label);
  expect(html).not.toContain('/synthetic');
});
it('renders editor controls for exact rule IDs and severity',()=>{
  const html=renderToStaticMarkup(<LogExplorer file={new File([sample],'audit.json')} formatId="modsecurity-v3-audit-json" format="ModSecurity v3 Audit JSON"
    problem={null} totalRecords={30} initialFilters={{modsecRule:'942100'}} onBack={()=>{}}/>);
  expect(html).toContain('ID de regla exacto');
  expect(html).toContain('942100');
  expect(html).toContain('Filtrar severidad de regla');
});
