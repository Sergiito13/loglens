import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from './detectLogFormat';
import { acceptsLogFilename } from '../processing/logFileExtensions';
import { WINDOWS_EVENT_NAMESPACE as NS } from '../parsers/windowsEventXmlSyntax';

const event = `<Event xmlns="${NS}"><System><Provider Name="Demo"/><EventID>9</EventID></System></Event>`;

describe('Windows event XML detection', () => {
  it('recognizes a single event, a list, fragments and a bounded prefix', () => {
    for (const xml of [event, `<?xml version="1.0"?><Events>\n${event}\n</Events>`, event + '\n' + event,
      event.slice(0, -17) + 'x'.repeat(70000)]) {
      expect(detectLogFormat(xml).format).toBe('windows-event-xml');
    }
    expect(detectLogFormat(`<Events><Event><System><Provider Name="Demo"/><EventID>1</EventID></System></Event></Events>`).format).toBe('unknown');
    expect(detectLogFormat('<root>' + event + '</root>').format).toBe('unknown');
    expect(detectLogFormat('<!DOCTYPE Events>' + event).format).toBe('unknown');
  });
  it('reads BOM-marked UTF-16 exports without recognizing general XML', async () => {
    const bytes = new Uint8Array(2 + event.length * 2);
    bytes.set([255, 254]);
    for (let i = 0; i < event.length; i++) {
      bytes[i * 2 + 2] = event.charCodeAt(i) & 255;
      bytes[i * 2 + 3] = event.charCodeAt(i) >> 8;
    }
    expect((await detectFileFormat(new File([bytes], 'events.xml'))).format).toBe('windows-event-xml');
    expect(acceptsLogFilename('events.XML')).toBe(true);
    expect(acceptsLogFilename('events.evtx')).toBe(false);
  });
});
