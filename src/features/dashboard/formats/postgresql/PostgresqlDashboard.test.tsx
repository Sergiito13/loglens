import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { PostgresqlDashboardAggregator } from '../../../../core/logs/analysis/postgresqlDashboardSummary';

const row = (fields: Record<string, unknown> = {}) => JSON.stringify({
  timestamp: '2026-12-27 09:00:00.001 UTC', session_id: '69510000.1a', line_num: 1,
  error_severity: 'ERROR', state_code: '23505', dbname: 'orders', message: 'duplicate key', ...fields,
});

it('links valid rows, measured statements and exact incident windows without mixing ambiguous zones', async () => {
  const file = new File([[row(), row({error_severity:'WARNING'}),
    row({ error_severity:'LOG', message:'duration: 125.000 ms  statement: SELECT 1' }),
    row({timestamp:'2026-12-27 09:00:00.001 CST'}),
    row({timestamp:'2026-12-27 09:00:01.000 UTC'}),
    row({error_severity:'LOG',message:'duration: 400.000 ms  bind prep: SELECT 1'}),
    'invalid'].join('\n')], 'postgresql.json');
  const result = await processLogFile(file);
  expect(result.postgresqlDashboard).toMatchObject({errors:3,warnings:1,timedStatements:1});
  expect(result.invalidLines).toBe(1);
  const adapter = getEditorAdapter(result.format);
  const match = (filters: Record<string,string>) => scanMatches(file,{problem:null,text:'',filters},adapter);
  const t = Date.parse('2026-12-27T09:00:00Z');
  expect(await match({pgRecord:'valid'})).toEqual([1,2,3,4,5,6]);
  expect(await match({pgRecord:'timed'})).toEqual([3]);
  expect(await match({pgRecord:'incident',pgWindow:'utc:'+t+':'+(t+1000)})).toEqual([1,2]);
  expect(await match({pgRecord:'incident',pgWindow:'local:CST:'+t+':'+(t+1000)})).toEqual([4]);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for (const label of ['Causas por SQLSTATE','Clave duplicada','Bases de datos afectadas','Consultas con mayor duración','Actividad de incidencias','1 líneas sin interpretar']) expect(html).toContain(label);
});

it('handles empty summaries and normal records without invented errors or durations', async () => {
  expect(new PostgresqlDashboardAggregator().result()).toMatchObject({errors:0,warnings:0,timedStatements:0,trends:[],slowest:[]});
  const file = new File([row({error_severity:'LOG',state_code:'00000',message:'checkpoint complete'})], 'postgresql.json');
  const result = await processLogFile(file);
  expect(result.postgresqlDashboard).toMatchObject({errors:0,warnings:0,timedStatements:0});
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  expect(html).toContain('No hay errores ni avisos con fecha.');
  expect(html).toContain('El archivo no contiene consultas con una duración identificable.');
});