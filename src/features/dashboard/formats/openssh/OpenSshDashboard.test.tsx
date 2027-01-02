import { expect,it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
it('routes native SSH records to the dashboard with filters and report access',async()=>{
 const file=new File(['Jan  1 08:15:00 server sshd[42]: Accepted publickey for alice from 192.0.2.1 port 54321 ssh2\nJan  1 08:15:02 server sshd[42]: Failed password for bob from 192.0.2.2 port 1234 ssh2'],'auth.log');
 const result=await processLogFile(file);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 for(const text of ['OpenSSH (sshd)','Aceptados','Fallidos','Usuario inválido','IPs de origen','Usuarios registrados','Puerto','Sin interpretar','No son ataques','Abrir en el editor','Generar informe'])expect(html).toContain(text);
});