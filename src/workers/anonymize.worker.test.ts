import { afterEach, expect, it, vi } from 'vitest';
import type { ExportSource } from '../core/export/anonymize';
import type { AnonymizeResponse } from './anonymize.worker';
afterEach(() => vi.unstubAllGlobals());

it('worker exposes only redacted result or generic error, never raw values', async () => {
  const messages: AnonymizeResponse[] = [];
  const scope = { onmessage: null as ((request: {data: ExportSource}) => Promise<void>) | null,
    postMessage: (message: AnonymizeResponse) => messages.push(message) };
  vi.stubGlobal('self', scope);
  await import('./anonymize.worker');
  await scope.onmessage!({data:{kind:'rows',rows:[{number:8,text:'token=never-share-me'}]}});
  expect(messages).toMatchObject([{ok:true,result:{filename:'loglens-registros-redactados.txt',text:'token=[REDACTED]\n'}}]);
  await scope.onmessage!({data:{kind:'file',file:new File([new Uint8Array([0xff])],'private-filename')}});
  expect(messages[1]).toEqual({ok:false});
  expect(JSON.stringify(messages)).not.toContain('private-filename');
  expect(JSON.stringify(messages)).not.toContain('never-share-me');
});
