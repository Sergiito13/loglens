import { afterEach, expect, it, vi } from 'vitest';
import { mongodbSample } from '../logs/parsers/fixtures/mongodbJsonFixture';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import type { EditorRequest, EditorResponse } from './types';
afterEach(()=>vi.unstubAllGlobals());

it('opens and inspects original MongoDB rows from the real editor worker',async()=>{
  vi.resetModules();
  const file=new File([mongodbSample],'mongo.log');
  const messages:EditorResponse[]=[];
  const scope={onmessage:null as ((request:{data:EditorRequest})=>Promise<void>)|null,postMessage(message:EditorResponse){messages.push(message);}};
  vi.stubGlobal('self',scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({data:{type:'open',file,formatId:'mongodb-json',problem:null}});
  await scope.onmessage!({data:{type:'page',id:1,offset:0,focusLine:10,query:{mode:'all',text:'',filters:{slowQuery:'true',namespace:'demo.orders'}}}});
  const page=messages.find(message=>message.type==='page');
  expect(page).toMatchObject({page:{totalItems:1}});
  const line=page?.page.blocks.find(block=>block.kind==='line' && block.row.number===10);
  expect(line).toMatchObject({kind:'line',row:{number:10,text:mongodbSample.split('\n')[9]}});
  const inspected=line?.kind==='line' && inspectLogLine(line.row,getEditorAdapter('mongodb-json'));
  expect(inspected).toMatchObject({badge:{label:'I'},message:'Slow query',fields:expect.arrayContaining([{id:'duration',label:'Duración (ms)',value:250}])});
});
