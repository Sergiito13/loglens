import { afterEach, expect, it, vi } from 'vitest';
import { dockerJsonSample } from '../logs/parsers/fixtures/dockerJsonFixture';
import type { EditorRequest, EditorResponse } from './types';
afterEach(()=>vi.unstubAllGlobals());

it('opens the source JSON line from actual editor worker',async()=>{
  vi.resetModules();
  const file=new File([dockerJsonSample],'container-json.log');
  const messages:EditorResponse[]=[];
  const scope={onmessage:null as ((request:{data:EditorRequest})=>Promise<void>)|null,postMessage(message:EditorResponse){messages.push(message);}};
  vi.stubGlobal('self',scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({data:{type:'open',file,formatId:'docker-json-file',problem:null}});
  await scope.onmessage!({data:{type:'page',id:1,offset:0,focusLine:2,query:{mode:'all',text:'',filters:{stream:'stderr'}}}});
  const page=messages.find(message=>message.type==='page');
  expect(page).toMatchObject({page:{totalItems:1}});
  expect(page?.page.blocks).toContainEqual(expect.objectContaining({kind:'line',row:expect.objectContaining({number:2,text:expect.stringContaining('Diagnostic note')})}));
});
