import { renderToStaticMarkup } from 'react-dom/server';
import { describe,expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
const header='ID,Date,Time,Description,IP Address,Host Name,MAC Address,User Name';
describe('DHCP dashboard',()=>{
 it('renders actual dashboard and report controls with physical observations',async()=>{
   const file=new File([header+'\n11,12/29/26,12:00:00,Renew,192.0.2.1,pc.example,ABCDEF012345,'], 'DhcpSrvLog-Tue.log');
   const result=await processLogFile(file);
   const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
   for(const text of ['Windows DHCP Server Audit','IPv4 registradas','IDs de auditoría','11 · Renovación','Hosts registrados','MAC / identificadores','pc.example','Línea 2','Abrir en el editor','Generar informe'])expect(html).toContain(text);
 });
});
