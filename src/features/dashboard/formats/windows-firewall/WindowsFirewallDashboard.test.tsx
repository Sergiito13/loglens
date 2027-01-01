import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {DashboardScreen} from '../../DashboardScreen';
import type {DashboardProps} from '../../types';
import {processLogFile} from '../../../../core/logs/processing/processLogFile';
const text='#Software: Microsoft Windows Firewall\n#Fields: date time action protocol src-ip dst-ip src-port dst-port size path\n2026-12-31 16:00:00 DROP TCP 192.0.2.1 198.51.100.1 1234 443 42 RECEIVE\n';
describe('Windows Firewall dashboard',()=>{
 it('renders firewall decisions, ranks, exact physical lines and common report controls',async()=>{
  const file=new File([text],'demo.log'),result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const item of ['Windows Firewall (pfirewall.log)','DROP (descartado)','Protocolos','IP de origen','192.0.2.1','Abrir línea 3','Generar informe','no acredita'])expect(html).toContain(item);
 });
});
