import { expect,it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
it('renders dedicated Squid dashboard and native observed fields',async()=>{
 const file=new File(['1798880000.123 42 192.0.2.1 TCP_HIT/200 4096 GET https://example.test/a - HIER_NONE/- text/html\n1798880001.004 250 2001:db8::1 TCP_MISS/503 8192 GET https://example.test/b - HIER_DIRECT/198.51.100.2 text/plain'],'access.log');
 const result=await processLogFile(file);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 for(const label of ['Squid Access','Etiqueta HIT','Etiqueta MISS','Etiqueta DENIED','Bytes entregados','Duración media','Códigos registrados','Cliente','Abrir en el editor','Generar informe','No son ataques ni sesiones únicas'])expect(html).toContain(label);
});
