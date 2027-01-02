import { expect,it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
it('renders the specific Postfix dashboard with delivery outcomes and caveats',async()=>{
 const file=new File(['Jan  1 08:15:00 mx postfix/qmgr[123]: ABC123DEF: from=<user@example.test>, status=expired, returned to sender\nJan  1 08:15:01 mx postfix/smtpd[124]: NOQUEUE: reject: RCPT from mx[192.0.2.1]: 550 5.1.1 user unknown'],'mail.log');
 const result=await processLogFile(file);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 for(const label of ['Postfix Mail Log','Entregas sent','Diferidos','Rebotados','Expirado','Rechazo NOQUEUE','Procesos Postfix','Queue ID registrados','Códigos DSN','No son mensajes únicos','Abrir en el editor','Generar informe'])expect(html).toContain(label);
});
