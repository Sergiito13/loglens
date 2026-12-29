import { describe,expect,it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';

const row={ts:1760000000,uid:'CA','id.orig_h':'192.0.2.1','id.orig_p':32768,'id.resp_h':'198.51.100.1','id.resp_p':443,proto:'tcp',conn_state:'SF',duration:1,orig_bytes:42,resp_bytes:0};
describe('Zeek dashboard',()=>{
 it('renders specific metrics, semantic states and clickable filters',async()=>{
   const file=new File([[row,{...row,conn_state:'S0'}].map(record=>JSON.stringify(record)).join('\n')],'conn.log');
   const result=await processLogFile(file);
   const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
   for(const expected of ['Zeek Conn.log','Resultados observados','Payload observado','Sin respuesta (S0)','Duración p95','Orígenes con más conexiones','198.51.100.1:443','Conexiones más largas','Ver Conexiones en el editor','Generar informe'])expect(html).toContain(expected);
   expect(html).not.toContain('<dialog');
 });
 it('does not replace missing counters with zero',async()=>{
   const file=new File([JSON.stringify({...row,duration:null,orig_bytes:null,resp_bytes:null})],'conn.log');
   const result=await processLogFile(file);
   const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
   expect(html).toContain('Sin datos');
   expect(html).toContain('Sin duraciones registradas');
 });
});
