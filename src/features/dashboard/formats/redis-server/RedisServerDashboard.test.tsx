import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { RedisServerAggregator } from '../../../../core/logs/analysis/redisServerSummary';
import { redisRows } from '../../../../core/logs/parsers/fixtures/redisServerFixture';

it('renders Redis dashboard from detected input, labels wall clock and original warning line', async () => {
  const file = new File([redisRows.join('\n')], 'redis.log');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['Redis Server', 'Avisos', 'Roles del servidor', 'Procesos (PID)', 'Hora del servidor (sin zona horaria)', 'Últimos avisos', 'Línea 3', 'S · Réplica']) expect(html).toContain(label);
  expect(html).not.toContain('Sin severidad');
  expect(html).not.toContain('Error word in notice remains notice');
});

it('matches only native operational messages and retains explicit levels, even with no warnings', async () => {
  const file = new File([
    '326:M 25 Dec 2026 10:00:00.001 * Ready to accept connections tcp\n',
    '326:M 25 Dec 2026 10:00:01.001 * Background saving started by pid 88\n',
    '328:S 25 Dec 2026 10:00:02.001 # Connection with master lost.\n',
    '329:X 25 Dec 2026 10:00:03.001 # +sdown master cache 192.0.2.10 6379\n',
    '326:M 25 Dec 2026 10:00:04.001 * Error memory connection mentioned in unrelated message\n',
    '326:M 25 Dec 2026 10:00:05.001 * +sdown master cache 192.0.2.10 6379\n',
    'invalid\n',
  ],'redis.log');
  const result=await processLogFile(file);
  expect(result.redisServer).toMatchObject({events:6,recognized:4,levels:{NOTICE:4,WARNING:2},
    topics:[{topic:'persistence',count:1,warnings:0},{topic:'replication',count:1,warnings:1},{topic:'availability',count:1,warnings:0},{topic:'memory',count:0,warnings:0},{topic:'sentinel',count:1,warnings:1}]});
  expect(result.invalidLines).toBe(1);
  const adapter=getEditorAdapter('redis-server');
  const match=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter);
  expect(await match({redisRecord:'recognized'})).toEqual([1,2,3,4]);
  expect(await match({redisTopic:'replication',redisLevel:'WARNING'})).toEqual([3]);
  expect(await match({redisTopic:'sentinel'})).toEqual([4]);
  expect(await match({redisRecord:'valid'})).toEqual([1,2,3,4,5,6]);
  const empty=new RedisServerAggregator().result();
  expect(empty).toMatchObject({events:0,recognized:0,recentTopics:[],latestWarnings:[]});
  const normal=await processLogFile(new File(['326:M 25 Dec 2026 10:00:00.001 * Ready to accept connections tcp'],'redis.log'));
  expect(normal.redisServer).toMatchObject({events:1,recognized:1,levels:{WARNING:0}});
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  expect(html).toContain('Evictions y latencia de comandos requieren INFO o SLOWLOG');
  expect(html).toContain('Diagnóstico operativo');
});
it('reports actual native memory samples without combining process totals or inventing missing metrics',async()=>{
  const file=new File([
    '326:M 25 Dec 2026 10:00:00.001 . 4 clients connected (1 replicas), 982432 bytes in use\n',
    '328:S 25 Dec 2026 10:00:01.001 - 2 clients connected (0 slaves), 1200000 bytes in use\n',
    '326:M 25 Dec 2026 10:00:02.001 . 7 clients connected (1 replicas), 990000 bytes in use\n',
    '326:M 25 Dec 2026 10:00:03.001 * unrelated memory message\n',
  ],'redis.log');
  const result=await processLogFile(file);
  expect(result.redisServer).toMatchObject({memorySamples:3,latestMemory:{line:3,pid:'326',clients:7,replicas:1,bytes:990000},peakMemory:{line:2,pid:'328',bytes:1200000}});
  const adapter=getEditorAdapter('redis-server');
  expect(await scanMatches(file,{problem:null,text:'',filters:{redisRecord:'memory-sample'}},adapter)).toEqual([1,2,3]);
});