import { describe,expect,it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
describe('UFW dashboard',()=>{
 it('uses the native dashboard and warns against interpreting audit as a decision',async()=>{
   const file=new File(['[UFW BLOCK] IN=eth0 OUT= SRC=192.0.2.1 DST=198.51.100.2 LEN=60 PROTO=TCP SPT=1234 DPT=22\n[UFW AUDIT] IN= OUT=eth1 SRC=2001:db8::1 DST=2001:db8::2 LEN=48 PROTO=ICMPv6 TYPE=128 CODE=0'],'ufw.log');
   const result=await processLogFile(file);
   const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps["session"]} onNewFile={()=>{}}/>);
   for(const text of ['UFW Firewall','Bloqueados','Permitidos','Auditoría','Protocolos registrados','Puertos de destino','Interfaces de entrada','Interfaces de salida','IP de origen','IP de destino','Sin interpretar','No son flujos únicos ni ataques confirmados','Abrir en el editor','Generar informe'])expect(html).toContain(text);
 });
});
