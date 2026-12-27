import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { SqlServerAggregator } from '../../../../core/logs/analysis/sqlServerErrorSummary';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { sqlServerTextFile } from '../../../../core/logs/processing/sqlServerEncoding';
import { sqlServerSample, utf16Fixture } from '../../../../core/logs/parsers/fixtures/sqlServerFixture';

it('renders SQL Server records, explicit severity, source hour and original error line', async () => {
  const file = new File([sqlServerSample], 'ERRORLOG');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['SQL Server ERRORLOG','Registros','Sin severidad','Procesos','Códigos','Severidades','Últimos errores','Línea 3']) expect(html).toContain(label);
  expect(html).not.toContain('Synthetic diagnostic detail');
});

it('separates severity ranges and exact code/state pairs, preserving UTF-16 line numbers and local time windows',async()=>{
 const rows=[
  '2026-12-27 09:00:00.001 Server Microsoft SQL Server synthetic startup',
  '2026-12-27 09:00:00.002 Logon Error: 18456, Severity: 14, State: 8.',
  '2026-12-27 09:00:00.003 Logon Error: 18456, Severity: 14, State: 5.',
  '2026-12-27 09:00:00.004 spid52 Error: 9002, Severity: 17, State: 2.',
  '2026-12-27 09:00:01.000 spid53 Error: 824, Severity: 24, State: 2.',
  '2026-12-27 09:00:01.001 spid53 Error: 825, Severity: 10, State: 1.',
  '2026-12-27 09:00:01.002 spid53 Synthetic diagnostic detail',
  'invalid',
 ];
 const file=new File([utf16Fixture(rows.join('\r\n'))],'ERRORLOG');
 const result=await processLogFile(file);
 expect(result.invalidLines).toBe(1);
 expect(result.sqlServer).toMatchObject({events:7,errors:4,informational:1,unknown:2,
  bands:{'0-10':1,'11-16':2,'17-19':1,'20-25':1},
  diagnosticPairs:[{name:'18456:8',count:1},{name:'18456:5',count:1},{name:'9002:2',count:1},{name:'824:2',count:1}],
  trend:{clock:'local',buckets:[{errors:3},{errors:1}]}});
 const adapter=getEditorAdapter('sql-server-error');
 const input=await sqlServerTextFile(file);
 const match=(filters:Record<string,string>)=>scanMatches(input,{problem:null,text:'',filters},adapter);
 expect(await match({sqlRecord:'valid'})).toEqual([1,2,3,4,5,6,7]);
 expect(await match({sqlRecord:'UNKNOWN'})).toEqual([1,7]);
 expect(await match({sqlBand:'20-25'})).toEqual([5]);
 expect(await match({sqlRecord:'ERROR',errorNumber:'18456',state:'8'})).toEqual([2]);
 const t=Date.parse('2026-12-27T09:00:00Z');
 expect(await match({sqlWindow:t+':'+(t+1000)})).toEqual([2,3,4]);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 expect(html).toContain('Errores por código y estado');
 expect(html).toContain('Inicio de sesión fallido');
 const editor=renderToStaticMarkup(<LogExplorer file={input as File} formatId="sql-server-error" format="SQL Server" problem={null} totalRecords={7} initialFilters={{errorNumber:'18456',state:'8'}} onBack={()=>{}}/>);
 expect(editor).toContain('Estado exacto');
 expect(editor).toContain('value="8"');
});

it('does not infer errors from text or an empty summary',async()=>{
 expect(new SqlServerAggregator().result()).toMatchObject({events:0,errors:0,trend:null,diagnosticPairs:[],bands:{'0-10':0,'11-16':0,'17-19':0,'20-25':0}});
 const file=new File(['2026-12-27 09:00:00.01 Server Microsoft SQL Server synthetic error word'],'ERRORLOG');
 const result=await processLogFile(file);
 expect(result.sqlServer).toMatchObject({events:1,errors:0,unknown:1});
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 expect(html).toContain('No hay errores con severidad explícita.');
});