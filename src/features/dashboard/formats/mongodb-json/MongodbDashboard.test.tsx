import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { MongodbAggregator } from '../../../../core/logs/analysis/mongodbJsonSummary';
import { mongoRecord, mongodbSample } from '../../../../core/logs/parsers/fixtures/mongodbJsonFixture';

it('renders native diagnostics, component and slow-query navigation and common report',async()=>{
  const file=new File([mongodbSample],'mongo.log');
  const result=await processLogFile(file);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const label of ['MongoDB / JSON log','Componentes','Contextos','Consultas lentas observadas','demo.orders','P95 estimado','UTC','Línea 10','Generar informe']) expect(html).toContain(label);
});

it('exposes all MongoDB text filters in the actual explorer entry point',()=>{
  const file=new File([mongodbSample],'mongo.log');
  const html=renderToStaticMarkup(<LogExplorer file={file} formatId="mongodb-json" format="MongoDB" problem={null} totalRecords={8} initialFilters={{context:'conn1'}} onBack={()=>{}}/>);
  for(const label of ['Componente exacto','Contexto exacto','Namespace exacto','ID de evento exacto','Filtrar consultas']) expect(html).toContain(label);
  expect(html).toContain('value="conn1"');
});

it('links slow-query namespaces and plans, keeps explicit errors and missing diagnostics separate',async()=>{
  const rows=[
    mongoRecord({msg:'Slow query',c:'COMMAND',attr:{ns:'demo.orders',planSummary:'COLLSCAN',durationMillis:150,docsExamined:5000,keysExamined:0,nreturned:12}}),
    mongoRecord({msg:'Slow query',c:'COMMAND',attr:{ns:'demo.orders',planSummary:'IXSCAN { id: 1 }'}}),
    mongoRecord({msg:'Slow query',c:'COMMAND',attr:{durationMillis:98}}),
    mongoRecord({msg:'Other',attr:{ns:'demo.orders',planSummary:'COLLSCAN',durationMillis:9999}}),
    mongoRecord({s:'E',id:900001,msg:'Synthetic failure'}),
    mongoRecord({s:'F',id:900001,msg:'Synthetic fatal'}),
    mongoRecord({s:'I',id:900001,msg:'Synthetic info'}),
    'invalid',
  ];
  const file=new File([rows.join('\n')],'mongo.ndjson');
  const result=await processLogFile(file);
  expect(result.invalidLines).toBe(1);
  expect(result.mongodbJson).toMatchObject({events:7,errors:2,slowQueries:3,timedSlowQueries:2,missingNamespaces:1,missingPlans:1,
    errorIds:[{name:'900001',count:2}],slowNamespaces:[{name:'demo.orders',count:2}],slowPlans:[{name:'COLLSCAN',count:1},{name:'IXSCAN { id: 1 }',count:1}],
    slowest:[{line:1,durationMs:150,plan:'COLLSCAN',docsExamined:5000,keysExamined:0,returned:12},{line:3,durationMs:98}]});
  const adapter=getEditorAdapter('mongodb-json');
  const match=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter);
  expect(await match({mongoRecord:'valid'})).toEqual([1,2,3,4,5,6,7]);
  expect(await match({mongoRecord:'timed'})).toEqual([1,3]);
  expect(await match({slowQuery:'true',namespace:'demo.orders'})).toEqual([1,2]);
  expect(await match({slowQuery:'true',planSummary:'COLLSCAN'})).toEqual([1]);
  expect(await match({level:'@mongo-errors',eventId:'900001'})).toEqual([5,6]);
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for(const name of ['Planes de ejecución registrados','Namespaces con consultas lentas','ID de eventos de error','N/D']) expect(html).toContain(name);
});

it('does not invent slow queries, IDs or durations with empty or informational logs',async()=>{
  expect(new MongodbAggregator().result()).toMatchObject({events:0,slowPlans:[],slowNamespaces:[],errorIds:[],slowP95Ms:null});
  const file=new File([mongoRecord({msg:'ordinary info'})],'mongo.log');
  const result=await processLogFile(file);
  expect(result.mongodbJson).toMatchObject({events:1,errors:0,slowQueries:0,timedSlowQueries:0,slowMaxMs:null});
  const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  expect(html).toContain('No hay errores registrados.');
  expect(html).toContain('No hay consultas con duración válida registrada.');
});