import { afterEach,expect,it,vi } from 'vitest';
import { criSample } from '../logs/parsers/fixtures/criFixture';
import type { EditorRequest,EditorResponse } from './types';
afterEach(()=>vi.unstubAllGlobals());
it('opens exact physical fragment via editor worker',async()=>{
  vi.resetModules();
  const file=new File([criSample],'container.log'),messages:EditorResponse[]=[];
  const scope={onmessage:null as ((request:{data:EditorRequest})=>Promise<void>)|null,postMessage(message:EditorResponse){messages.push(message);}};
  vi.stubGlobal('self',scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({data:{type:'open',file,formatId:'kubernetes-cri',problem:null}});
  await scope.onmessage!({data:{type:'page',id:1,offset:0,focusLine:1,query:{mode:'all',text:'',filters:{tag:'P',stream:'stdout'}}}});
  const page=messages.find(message=>message.type==='page');
  expect(page).toMatchObject({page:{totalItems:2}});
  expect(page?.page.blocks).toContainEqual(expect.objectContaining({kind:'line',row:expect.objectContaining({number:1,text:expect.stringContaining('stdout P first')})}));
});
