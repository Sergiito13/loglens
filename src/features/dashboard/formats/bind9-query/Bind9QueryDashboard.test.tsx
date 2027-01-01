import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {DashboardScreen} from '../../DashboardScreen';
import type {DashboardProps} from '../../types';
import {processLogFile} from '../../../../core/logs/processing/processLogFile';
const text='01-Jan-2027 12:00:00.123 queries: info: client @0x1234 192.0.2.1#1234 (sample.example): query: sample.example IN AAAA +E(0)T (198.51.100.1)';
it('renders native DNS dashboard, counters, rank controls and report action',async()=>{
 const file=new File([text],'demo.log'),result=await processLogFile(file);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 for(const item of ['BIND 9 DNS queries','Recursión solicitada','Nombres consultados','Tipos DNS observados','sample.example','192.0.2.1','Generar informe','No se deducen respuestas']) expect(html).toContain(item);
});
