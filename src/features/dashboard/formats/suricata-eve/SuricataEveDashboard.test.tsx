import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { eveSample,eveFlow } from '../../../../core/logs/parsers/fixtures/suricataEveFixture';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { buildEveActivity } from './eveActivity';

it('renders dedicated Suricata dashboard and report button via public entrypoint',async()=>{
  const file=new File([eveSample],'eve.json');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const label of ['Suricata EVE JSON','Prioridad 1','Acciones de regla','Veredicto del paquete','Firmas de alerta','Flujos correlacionados','Línea 5','Generar informe'])expect(html).toContain(label);
  expect(html).toContain('Ver flow_id 123456789');
});
it('does not imply alerts exist on telemetry-only export',async()=>{
  const file=new File([eveFlow],'eve.jsonl');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  expect(html).toContain('No se registraron alertas.');
  expect(html).toContain('Registros sin alerta');
});
it('shows original flow ID and precise editable filters in explorer',()=>{
  const html=renderToStaticMarkup(<LogExplorer file={new File([eveSample],'eve.json')} formatId="suricata-eve-json" format="Suricata EVE JSON"
    problem={null} totalRecords={4} initialFilters={{eveFlowId:'18446744073709551615'}} onBack={()=>{}}/>);
  expect(html).toContain('flow_id exacto');
  expect(html).toContain('18446744073709551615');
  expect(html).toContain('IP origen exacto');
});
it('preserves elapsed empty intervals and separates priority 1, alerts and observations',()=>{
  const rows=buildEveActivity({stepMs:1000,buckets:[
    {time:0,counts:{error:0,warn:2,critical:1,other:3}},
    {time:2000,counts:{error:0,warn:0,critical:0,other:1}},
  ]});
  expect(rows).toEqual([
    {start:0,end:1000,priorityOne:1,alerts:2,other:3},
    {start:1000,end:2000,priorityOne:0,alerts:0,other:0},
    {start:2000,end:3000,priorityOne:0,alerts:0,other:1},
  ]);
});
