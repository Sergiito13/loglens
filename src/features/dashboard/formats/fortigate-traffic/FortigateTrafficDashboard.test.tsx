import { describe,expect,it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
const row='date=2026-03-01 time=14:30:01 tz="+0100" logid="0000000013" type="traffic" subtype="forward" level="notice" vd="root" srcip=192.0.2.3 dstip=2001:db8::5 proto=6 policyid=0 service="HTTPS"';
describe('FortiOS dashboard',()=>{
 it('renders specific metrics and drilldowns without fabricated counters',async()=>{
   const file=new File([row+' action="close"\n'+row+' action="deny"\n'+row+' action="accept" utmaction="block"\nbad row'],'traffic.log');
   const result=await processLogFile(file);
   const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
   for(const expected of ['FortiGate / FortiOS Traffic','Resultados observados','Denegaciones explícitas','Bloqueos UTM','Sin datos','Política / VDOM','192.0.2.3','Últimas denegaciones','Ver Denegaciones explícitas en el editor','Generar informe','Abrir línea 2'])expect(html).toContain(expected);
   expect(html).not.toContain('<dialog');
 });
});