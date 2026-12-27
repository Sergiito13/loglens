import { afterEach, expect, it, vi } from 'vitest';
import { rabbitmqSample } from '../logs/parsers/fixtures/rabbitmqJsonFixture';
import { getEditorAdapter } from './adapters/registry';
import { inspectLogLine } from './inspectLine';
import type { EditorRequest, EditorResponse } from './types';
afterEach(() => vi.unstubAllGlobals());

it('opens and inspects original RabbitMQ rows through the real editor worker', async () => {
  vi.resetModules();
  const file = new File([rabbitmqSample], 'rabbitmq.log');
  const messages: EditorResponse[] = [];
  const scope = { onmessage: null as ((request:{data:EditorRequest})=>Promise<void>) | null, postMessage(message:EditorResponse) { messages.push(message); } };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: {type:'open',file,formatId:'rabbitmq-json',problem:null} });
  await scope.onmessage!({ data: {type:'page',id:1,offset:0,focusLine:2,query:{mode:'all',text:'',filters:{rabbitDomain:'rabbitmq.connection',rabbitPid:'<0.900.0>'}}} });
  const page = messages.find(message => message.type==='page');
  expect(page).toMatchObject({ page: { totalItems:1 } });
  const line = page?.page.blocks.find(block => block.kind==='line' && block.row.number===2);
  expect(line).toMatchObject({ kind:'line',row:{number:2,text:rabbitmqSample.split('\n')[1]} });
  const inspected = line?.kind==='line' && inspectLogLine(line.row,getEditorAdapter('rabbitmq-json'));
  expect(inspected).toMatchObject({ badge:{ label:'ERROR' },message:'Synthetic connection error',
    fields:expect.arrayContaining([{id:'pid',label:'PID Erlang',value:'<0.900.0>'},{id:'domain',label:'Dominio',value:'rabbitmq.connection'}]) });
});
