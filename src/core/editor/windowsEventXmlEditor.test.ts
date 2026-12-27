import { expect, it } from 'vitest';
import { scanMatches } from './relatedIndex';
import { getEditorAdapter } from './adapters/registry';
import { WINDOWS_EVENT_NAMESPACE as NS } from '../logs/parsers/windowsEventXmlSyntax';

it('supports source highlighting and inspection of complete single-line XML events', () => {
  const adapter = getEditorAdapter('windows-event-xml');
  const xml = `<Event xmlns="${NS}"><System><Provider Name="Demo"/><EventID>21</EventID><Level>3</Level></System></Event>`;
  const event = adapter.parser.parseLine(xml, 42);
  expect(event?.lineNumber).toBe(42);
  expect(adapter.inspect(event!)).toMatchObject({ badge: { label: 'WARNING' }, fields: expect.arrayContaining([expect.objectContaining({ id: 'eventId', value: 21 })]) });
  expect(adapter.parser.parseLine('<Event>', 42)).toBeNull();
  expect(adapter.filters.map(f=>f.id)).toContain('winEvent');
});

it('filters entire multiline source events by exact provider and ID, level and UTC', async()=>{
  const adapter=getEditorAdapter('windows-event-xml');
  const event=(provider:string,level:number,time:string)=>'<Event xmlns="'+NS+'">\n<System><Provider Name="'+provider+'"/><EventID>21</EventID><Level>'+level+'</Level><TimeCreated SystemTime="'+time+'"/></System>\n</Event>';
  const blob=new Blob([event('A',2,'2026-12-22T11:00:00Z'),'\n',event('B',2,'2026-12-22T11:00:01Z'),'\n',event('A',0,'2026-12-22T11:00:02Z')]);
  const query={problem:null,text:'',filters:{winEvent:'A · 21',winLevel:'errors'}};
  expect(await scanMatches(blob,query,adapter)).toEqual([1,2,3]);
  const t=Date.parse('2026-12-22T11:00:00Z');
  expect(await scanMatches(blob,{...query,filters:{winWindow:t+':'+(t+1000)}},adapter)).toEqual([1,2,3]);
  expect(await scanMatches(blob,{...query,filters:{winLevel:'LOG_ALWAYS'}},adapter)).toEqual([7,8,9]);
});