import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { auditSample } from '../../../../core/logs/parsers/fixtures/linuxAuditdFixture';

it('renders native Auditd dashboard, event grouping and common report action', async () => {
  const file = new File([auditSample], 'audit.log');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}} />);
  for (const label of ['Linux Auditd','Eventos agrupados','Fallo explícito','Resultados observados','Actividad de registros','Hosts registrados','UTC','lab-a','Línea 1','Generar informe']) expect(html).toContain(label);
});

it('exposes native filters in the actual explorer entry point', () => {
  const file = new File([auditSample], 'audit.log');
  const html = renderToStaticMarkup(<LogExplorer file={file} formatId="linux-auditd" format="Linux Auditd" problem={null} totalRecords={6}
  initialFilters={{auditHost:'lab-a'}} onBack={()=>{}} />);
  for (const label of ['Tipo Auditd exacto','Host Auditd exacto','Clave Auditd (host, ID) exacto','value="lab-a"']) expect(html).toContain(label);
});
