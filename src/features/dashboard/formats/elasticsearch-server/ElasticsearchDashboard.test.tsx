import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { ElasticsearchAggregator } from '../../../../core/logs/analysis/elasticsearchServerSummary';
import { elasticsearchLine } from '../../../../core/logs/parsers/fixtures/elasticsearchServerFixture';

it('renders native dashboard and report through the actual dashboard router', async () => {
  const file = new File([elasticsearchLine({ 'log.level': 'ERROR', 'error.type': 'DemoException' })], 'demo_server.json');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
  for (const label of ['Elasticsearch Server JSON','Clústeres','Nodos','Loggers','Tipos de excepción','DemoException','UTC','Línea 1','Generar informe']) expect(html).toContain(label);
});

it('exposes all native exact filters in the actual explorer toolbar', () => {
  const file = new File([elasticsearchLine()], 'demo_server.json');
  const html = renderToStaticMarkup(<LogExplorer file={file} formatId="elasticsearch-server-json" format="Elasticsearch" problem={null} totalRecords={1}
    initialFilters={{node:'node-demo'}} onBack={()=>{}}/>);
  for (const label of ['Clúster exacto','Nodo exacto','Logger exacto','Tipo de excepción exacto']) expect(html).toContain(label);
  expect(html).toContain('value="node-demo"');
});

it('separates duplicate node names by exact cluster and declared IDs, and filters counted errors and exceptions',async()=>{
 const rows=[
  elasticsearchLine({'log.level':'ERROR','elasticsearch.cluster.uuid':'uuid-a','elasticsearch.node.id':'id-a','error.type':'DemoException'}),
  elasticsearchLine({'log.level':'WARN','elasticsearch.cluster.uuid':'uuid-a','elasticsearch.node.id':'id-a'}),
  elasticsearchLine({'log.level':'INFO','elasticsearch.cluster.uuid':'uuid-a','elasticsearch.node.id':'id-a'}),
  elasticsearchLine({'log.level':'ERROR','elasticsearch.cluster.uuid':'uuid-b','elasticsearch.node.id':'id-b'}),
  elasticsearchLine({'log.level':'ERROR','elasticsearch.cluster.name':'other','elasticsearch.cluster.uuid':'uuid-c','elasticsearch.node.id':'id-c'}),
  elasticsearchLine({'log.level':'INFO','elasticsearch.cluster.name':undefined,'error.type':'DemoException'}),
  'invalid',
 ];
 const file=new File([rows.join('\n')],'demo.ndjson');
 const result=await processLogFile(file);
 expect(result.invalidLines).toBe(1);
 expect(result.elasticsearchServer).toMatchObject({events:6,errors:3,warnings:1,exceptionEvents:2,missingScopes:1,
   nodeScopes:[{scope:['demo-cluster','node-demo','uuid-a','id-a'],count:3,errors:1,warnings:1},
     {scope:['demo-cluster','node-demo','uuid-b','id-b'],count:1,errors:1,warnings:0},
     {scope:['other','node-demo','uuid-c','id-c'],count:1,errors:1,warnings:0}]});
 const adapter=getEditorAdapter('elasticsearch-server-json');
 const match=(filters:Record<string,string>)=>scanMatches(file,{problem:null,text:'',filters},adapter);
 const esScope=JSON.stringify(['demo-cluster','node-demo','uuid-a','id-a']);
 expect(await match({esRecord:'valid'})).toEqual([1,2,3,4,5,6]);
 expect(await match({esRecord:'exception'})).toEqual([1,6]);
 expect(await match({esScope})).toEqual([1,2,3]);
 expect(await match({esScope,level:'@elasticsearch-errors'})).toEqual([1]);
 expect(await match({esScope,level:'WARN'})).toEqual([2]);
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 expect(html).toContain('Incidencias por identidad de nodo');
 expect(html).toContain('uuid-a');
 expect(html).toContain('uuid-b');
});

it('does not infer errors or health from empty input or informational text',async()=>{
 expect(new ElasticsearchAggregator().result()).toMatchObject({events:0,errors:0,nodeScopes:[],missingScopes:0});
 const file=new File([elasticsearchLine({message:'ERROR word in INFO event'})],'demo_server.json');
 const result=await processLogFile(file);
 expect(result.elasticsearchServer).toMatchObject({events:1,errors:0,warnings:0,exceptionEvents:0});
 const html=renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}}/>);
 expect(html).toContain('No hay errores registrados.');
});