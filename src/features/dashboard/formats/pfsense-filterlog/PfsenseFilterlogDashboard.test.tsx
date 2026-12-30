import { renderToStaticMarkup } from 'react-dom/server';
import { describe,expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';

const pass='5,,,1700000005,igb1,match,pass,out,4,0x0,,64,1,0,none,17,udp,76,192.0.2.1,198.51.100.2,49153,53,48';
describe('pfSense dashboard',()=>{
  it('renders actual dashboard and report controls with no invented errors for pass-only traffic',async()=>{
    const file=new File([pass+'\n'+pass+'\nmalformed'], 'filter.log');
    const result=await processLogFile(file);
    const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
    for(const text of ['pfSense Filterlog','Permitidos','Bloqueados','Rechazados','Reglas · Tracker','IP de origen','IP de destino','Puertos de destino','Sin interpretar','Sin fechas absolutas','No se han observado decisiones block ni reject','Abrir en el editor','Generar informe']) expect(html).toContain(text);
    expect(html.match(/class="ll-dash-metric\b/gu)).toHaveLength(4);
  });
});
