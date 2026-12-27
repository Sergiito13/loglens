import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { MysqlErrorDashboardAggregator } from '../../../../core/logs/analysis/mysqlErrorDashboardSummary';

const row=(time:string,thread:string,level:string,code:string,subsystem:string,message:string)=>time+' '+thread+' ['+level+'] ['+code+'] ['+subsystem+'] '+message;
it('links subsystem, severity, code, exact long thread ID, and half-open UTC window',async()=>{
 const rows=[
  row('2026-12-27T09:00:00.001000Z','18446744073709551615','Error','MY-012592','InnoDB','Synthetic fault'),
  row('2026-12-27T10:00:00.002000+01:00','18446744073709551615','Warning','MY-012592','innodb','Synthetic warning'),
  row('2026-12-27T09:00:01.000000Z','18446744073709551614','Error','MY-012592','InnoDB','Another fault'),
  row('2026-12-27T09:00:00.003000Z','0','System','MY-010116','Server','Startup'),
  row('2026-12-27T09:00:00.004000Z','1','Note','MY-012592','InnoDB','Error word only'),
  'unparsed',
 ];
 const file=new File([rows.join('\n')],'mysql.err');
 const result=await processLogFile(file);
 expect(result.invalidLines).toBe(1);
 expect(result.mysqlErrorDashboard).toMatchObject({errors:2,warnings:1,systems:1,notes:1,
   subsystemIncidents:[{name:'InnoDB',errors:2,warnings:1}],threads:[{name:'18446744073709551615',errors:1,warnings:1},{name:'18446744073709551614',errors:1,warnings:0}],
   diagnostics:[{level:'Error',code:'MY-012592',subsystem:'InnoDB',count:2},{level:'Warning',code:'MY-012592',subsystem:'innodb',count:1}]});
 const adapter=getEditorAdapter('mysql-error');
 const match=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter);
 expect(await match({mysqlRecord:'valid'})).toEqual([1,2,3,4,5]);
 expect(await match({mysqlRecord:'regular'})).toEqual([4,5]);
 expect(await match({mysqlRecord:'incident',threadId:'18446744073709551615'})).toEqual([1,2]);
 expect(await match({level:'Warning',errorCode:'MY-012592',subsystem:'InnoDB'})).toEqual([2]);
 const t=Date.parse('2026-12-27T09:00:00Z');
 expect(await match({mysqlWindow:t+':'+(t+1000)})).toEqual([1,2]);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 expect(html).toContain('Incidencias por subsistema');
 expect(html).toContain('Hilos con incidencias');
 expect(html).toContain('Diagnósticos por código MY');
 expect(html).toContain('18446744073709551615');
});

it('does not imply errors from System/Note or empty summaries',async()=>{
 expect(new MysqlErrorDashboardAggregator().result()).toMatchObject({errors:0,warnings:0,systems:0,notes:0,diagnostics:[],subsystemIncidents:[],threads:[],trend:null});
 const file=new File([row('2026-12-27T09:00:00.001000Z','1','Note','MY-012592','InnoDB','Error word only')],'mysql.err');
 const result=await processLogFile(file);
 expect(result.mysqlErrorDashboard).toMatchObject({errors:0,warnings:0,notes:1});
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 expect(html).toContain('No hay errores ni avisos con fecha.');
});