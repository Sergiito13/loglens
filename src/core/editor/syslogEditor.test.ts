import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';
import { createSyslogErrorPeakRange } from '../logs/processing/tableTimeRange';

const rows = [
  '<131>1 2026-12-22T13:34:56Z demo service 42 EVT [data key="hello"] error',
  '<130>1 2026-12-22T13:34:56.999Z demo2 service 42 EVT - critical',
  '<132>1 2026-12-22T13:34:56Z demo service2 42 EVT - warning',
  '<131>Dec 22 13:34:56 demo service[42]: missing year',
  '<131>1 2026-12-22T13:34:57Z demo service 42 EVT - outside peak',
];
const file = new Blob([rows.join('\r\n')]);
const adapter = getEditorAdapter('syslog');

describe('Syslog editor', () => {
  it('filters exact hosts and services and exposes original structured data', async () => {
    const entry = adapter.parser.parseLine(rows[0], 1)!;
    expect(adapter.inspect(entry).sections?.[0].text).toBe('[data key="hello"]');
    expect(adapter.inspect(entry).actions[0]).toMatchObject({ filters: { host: 'demo' } });
    expect(await scanMatches(file, { text: '', problem: null, filters: { host: 'demo', app: 'service' } }, adapter)).toEqual([1, 4, 5]);
    expect(await scanMatches(file, { text: '', problem: null, filters: { level: '@syslog-errors', facility: 'local0' } }, adapter)).toEqual([1, 2, 4, 5]);
  });
  it('opens only dated errors in the selected UTC peak', async () => {
    const start = Date.parse('2026-12-22T13:34:56Z');
    expect(await scanMatches(file, { text: '', problem: null, filters: {}, peakRange: createSyslogErrorPeakRange(start, start) }, adapter)).toEqual([1, 2]);
  });
});

it('includes warnings in exact UTC windows but never guesses RFC3164 year',async()=>{
 const start=Date.parse('2026-12-22T13:34:56Z');
 expect(await scanMatches(file,{text:'',problem:null,filters:{syslogWindow:start+':'+(start+1000)}},adapter)).toEqual([1,2,3]);
 expect(await scanMatches(file,{text:'',problem:null,filters:{syslogRecord:'valid'}},adapter)).toEqual([1,2,3,4,5]);
});