import { afterEach, expect, it, vi } from 'vitest';
import { cloudTrailSample } from '../logs/parsers/fixtures/cloudTrailFixture';
import { processLogFile } from '../logs/processing/processLogFile';
import type { EditorRequest, EditorResponse } from './types';
afterEach(() => vi.unstubAllGlobals());

it('opens the actual source anchor in the physical-line editor worker', async () => {
  vi.resetModules();
  const file = new File([cloudTrailSample], 'cloudtrail.json');
  const result = await processLogFile(file);
  const target = result.cloudTrail!.rows[1];
  const messages: EditorResponse[] = [];
  const scope = { onmessage: null as ((request: { data: EditorRequest }) => Promise<void>) | null, postMessage(message: EditorResponse) { messages.push(message); } };
  vi.stubGlobal('self', scope);
  await import('../../workers/logEditor.worker');
  await scope.onmessage!({ data: { type: 'open', file, formatId: 'aws-cloudtrail', problem: null } });
  await scope.onmessage!({ data: { type: 'page', id: 1, offset: 0, focusLine: target.line, query: { mode: 'all', text: '', filters: {} } } });
  const page = messages.find(message => message.type === 'page');
  expect(page?.page.blocks).toContainEqual(expect.objectContaining({ kind: 'line', row: expect.objectContaining({ number: target.line, text: cloudTrailSample.split('\n')[target.line - 1] }) }));
});

