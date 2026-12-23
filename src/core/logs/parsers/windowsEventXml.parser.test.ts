import { describe, expect, it } from 'vitest';
import { readWindowsEventXml, windowsEventXmlParser } from './windowsEventXml.parser';
import { WINDOWS_EVENT_NAMESPACE as NS } from './windowsEventXmlSyntax';

const event = (id = 42, level = '2', extra = '') => `<Event xmlns="${NS}"><System><Provider Name="Demo &amp; Service"/><EventID>${id}</EventID><Level>${level}</Level><TimeCreated SystemTime="2026-12-22T11:00:00.1234567Z"/><EventRecordID>9007199254740993</EventRecordID><Channel>System</Channel><Computer>demo</Computer></System>${extra}</Event>`;

describe('Windows event XML parser', () => {
  it('reads complete records at their original physical lines, including a multiline opening tag and entity text', () => {
    const xml = `<?xml version="1.0"?>\r\n<Events>\r\n${event(42, '2', '<RenderingInfo><Message><![CDATA[Literal </Event>]]></Message></RenderingInfo>').replace('<Event ', '<Event\r\n ')}\r\n${event(7, '0')}\r\n</Events>`;
    const parsed = windowsEventXmlParser.parseText!(xml);
    expect(parsed.entries[0]).toMatchObject({ lineNumber: 3, level: 'ERROR', timestamp: '2026-12-22T11:00:00.123Z', message: 'Literal </Event>', metadata: { provider: 'Demo & Service', eventId: 42, recordId: '9007199254740993', endLineNumber: 4 } });
    expect(parsed.entries[0].raw.startsWith('<Event\r\n')).toBe(true);
    expect(parsed.entries[1]).toMatchObject({ lineNumber: 5, level: 'LOG_ALWAYS' });
    expect(parsed.issues).toEqual([]);
  });
  it('supports namespace prefixes, fragments, custom and missing levels without inventing timestamps', () => {
    const compact = event(99, '16').replace('2026-12-22T11:00:00.1234567Z', '2026-02-31T11:00:00Z');
    expect(windowsEventXmlParser.parseLine(compact, 21)).toMatchObject({ lineNumber: 21, timestamp: null, level: 'CUSTOM' });
    const prefixed = `<w:Event xmlns:w="${NS}"><w:System><w:Provider Name="demo"/><w:EventID>3</w:EventID></w:System></w:Event>`;
    const parsed = windowsEventXmlParser.parseText!(prefixed + event());
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0]).toMatchObject({ level: 'UNKNOWN', timestamp: null });
    expect(parsed.entries[1].metadata.ordinal).toBe(2);
  });
  it('does not trust nested payload tags, duplicate required fields, malformed documents or DTDs', () => {
    const nested = event(9, '4', '<EventData><Provider Name="not-system"/><EventID>8</EventID></EventData>');
    expect(windowsEventXmlParser.parseLine(nested, 1)?.metadata.eventId).toBe(9);
    const duplicate = event().replace('</System>', '<EventID>8</EventID></System>');
    expect(windowsEventXmlParser.parseText!(duplicate).issues).toHaveLength(1);
    for (const bad of ['<!DOCTYPE Event [<!ENTITY x "x">]>' + event(), event().slice(0, -4), event().replace('Demo &amp;', '&unknown;')]) {
      expect(() => readWindowsEventXml(bad, () => {}, () => {})).toThrow();
    }
  });
});
