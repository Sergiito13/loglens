import { expect, it } from 'vitest';
import { getEditorAdapter } from './adapters/registry';
import { WINDOWS_EVENT_NAMESPACE as NS } from '../logs/parsers/windowsEventXmlSyntax';

it('supports source highlighting and inspection of complete single-line XML events', () => {
  const adapter = getEditorAdapter('windows-event-xml');
  const xml = `<Event xmlns="${NS}"><System><Provider Name="Demo"/><EventID>21</EventID><Level>3</Level></System></Event>`;
  const event = adapter.parser.parseLine(xml, 42);
  expect(event?.lineNumber).toBe(42);
  expect(adapter.inspect(event!)).toMatchObject({ badge: { label: 'WARNING' }, fields: expect.arrayContaining([expect.objectContaining({ id: 'eventId', value: 21 })]) });
  expect(adapter.parser.parseLine('<Event>', 42)).toBeNull();
  expect(adapter.filters).toEqual([]);
});
