import { afterEach, expect, it, vi } from 'vitest';
import { sqlServerSample, utf16Fixture } from '../logs/parsers/fixtures/sqlServerFixture';
import { sqlServerTextFile } from '../logs/processing/sqlServerEncoding';
import type { EditorRequest, EditorResponse } from './types';

afterEach(() => vi.unstubAllGlobals());

it('navigates to the original physical line from the actual editor worker', async () => {
  vi.resetModules();
  const file = await sqlServerTextFile(new File([utf16Fixture(sqlServerSample)], 'ERRORLOG')) as File;
  const messages: EditorResponse[] = [];
  const scope = {
    onmessage: null as ((request: {data: EditorRequest}) => Promise<void>) | null,
    postMessage(message: EditorResponse) { messages.push(message); },
  };
  vi.stubGlobal('self',scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({data:{type:'open',file,formatId:'sql-server-error',problem:null}});
  await scope.onmessage!({data:{type:'page',id:1,offset:0,focusLine:3,query:{mode:'all',text:'',filters:{errorNumber:'50001'}}}});
  const page = messages.find(message => message.type === 'page');
  expect(page).toMatchObject({page:{totalItems:1}});
  expect(page?.page.blocks).toContainEqual(expect.objectContaining({kind:'line',row:expect.objectContaining({number:3,text:expect.stringContaining('Error: 50001')})}));
});
