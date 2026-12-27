import { afterEach, expect, it, vi } from 'vitest';
import { auditSample } from '../logs/parsers/fixtures/linuxAuditdFixture';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import type { EditorRequest, EditorResponse } from './types';
afterEach(() => vi.unstubAllGlobals());

it('opens an interleaved Auditd event by exact host and ID using the editor worker', async () => {
  vi.resetModules();
  const file = new File([auditSample], 'audit.log');
  const messages: EditorResponse[] = [];
  const scope = { onmessage: null as ((request:{data:EditorRequest})=>Promise<void>) | null, postMessage(message:EditorResponse) { messages.push(message); } };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: {type:'open',file,formatId:'linux-auditd',problem:null} });
  await scope.onmessage!({ data: {type:'page',id:1,offset:0,focusLine:4,query:{mode:'all',text:'',filters:{auditEvent:'["lab-a","1700000000.123:42"]'}}} });
  const result = messages.find(message => message.type==='page');
  expect(result).toMatchObject({ page: { totalItems:3 } });
  const line = result?.page.blocks.find(block => block.kind==='line' && block.row.number===4);
  expect(line).toMatchObject({ kind:'line',row:{number:4,text:auditSample.split('\n')[3]} });
  const inspected = line?.kind==='line' && inspectLogLine(line.row,getEditorAdapter('linux-auditd'));
  expect(inspected).toMatchObject({ badge:{ label:'PATH' },
    actions:expect.arrayContaining([{id:'audit-event',label:'Ver registros de este evento',filters:{auditEvent:'["lab-a","1700000000.123:42"]'}}]) });
});
