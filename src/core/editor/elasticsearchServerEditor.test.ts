import { afterEach, expect, it, vi } from 'vitest';
import { elasticsearchLine } from '../logs/parsers/fixtures/elasticsearchServerFixture';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import type { EditorRequest, EditorResponse } from './types';
afterEach(() => vi.unstubAllGlobals());

it('opens and inspects exact original server records through the editor worker', async () => {
  vi.resetModules();
  const target = elasticsearchLine({ 'log.level': 'ERROR', 'elasticsearch.node.name': 'node-target',
    'error.type': 'DemoException', 'error.stack_trace': 'first\nsecond' });
  const file = new File([elasticsearchLine(), '\n\n', target], 'demo_server.json');
  const messages: EditorResponse[] = [];
  const scope = { onmessage: null as ((request:{data:EditorRequest})=>Promise<void>)|null,
    postMessage(message:EditorResponse) { messages.push(message); } };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: { type:'open', file, formatId:'elasticsearch-server-json', problem:null } });
  await scope.onmessage!({ data: { type:'page', id:1, offset:0, focusLine:3,
    query:{mode:'all',text:'',filters:{node:'node-target',exceptionType:'DemoException'}} } });
  const page = messages.find(message => message.type==='page');
  expect(page).toMatchObject({ page:{totalItems:1} });
  const line = page?.page.blocks.find(block => block.kind==='line' && block.row.number===3);
  expect(line).toMatchObject({kind:'line',row:{number:3,text:target}});
  const inspection = line?.kind==='line' && inspectLogLine(line.row,getEditorAdapter('elasticsearch-server-json'));
  expect(inspection).toMatchObject({badge:{label:'ERROR'},fields: expect.arrayContaining([{id:'node',label:'Nodo',value:'node-target'}]),
    sections: [{id:'stackTrace',label:'Traza de excepción',text:'first\nsecond'}]});
});
