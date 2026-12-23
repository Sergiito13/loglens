import { expect, it } from 'vitest';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { windowsXmlEditorFile } from '../core/logs/processing/processWindowsEventXml';
import { WINDOWS_EVENT_NAMESPACE as NS } from '../core/logs/parsers/windowsEventXmlSyntax';

const record = (provider: string, id: number, level: number, computer = 'demo') => `<Event xmlns="${NS}"><System><Provider Name="${provider}"/><EventID>${id}</EventID><Level>${level}</Level><TimeCreated SystemTime="2026-12-22T11:00:00Z"/><Computer>${computer}</Computer><Channel>System</Channel></System></Event>`;

it('aggregates all events independently of retained preview and normalizes UTF-16 for the editor', async () => {
  const xml = '<Events>\r\n' + [record('service-a', 10, 1), record('service-b', 10, 2),
    record('service-a', 23, 3), record('service-a', 10, 0),
    record('service-a', 10, 16), record('service-a', 10, 4).replace('<EventID>10</EventID>', '<EventID>bad</EventID>')].join('\r\n') + '\r\n</Events>';
  const bytes = new Uint8Array(2 + xml.length * 2);
  bytes.set([255, 254]);
  for (let i = 0; i < xml.length; i++) { bytes[2 + 2 * i] = xml.charCodeAt(i) & 255; bytes[3 + 2 * i] = xml.charCodeAt(i) >> 8; }
  const file = new File([bytes], 'events.xml');
  const r = await processLogFile(file, { maxStoredEntries: 1, maxStoredIssues: 1 });
  expect(r.format).toBe('windows-event-xml');
  expect(r.windowsEventXml).toMatchObject({ events: 5, invalidEvents: 1, errors: 2, warnings: 1, unknownLevel: 1, undated: 0 });
  expect(r.windowsEventXml?.eventIds.tracked).toBe(3);
  expect(r.windowsEventXml?.providers.groups[0]).toMatchObject({ firstLine: 2, name: 'service-a', count: 4, errors: 1 });
  expect(r.temporal?.totalDated).toBe(5);
  expect(r.entries).toHaveLength(1);
  expect(r.truncatedEntries).toBe(true);
  expect(r.issues[0].lineNumber).toBe(7);
  const normalized = await windowsXmlEditorFile(file);
  expect(await normalized.text()).toBe(xml);
  expect(normalized.name).toBe(file.name);
});

it('bounds high-cardinality groups and counts the entire file', async () => {
  const count = 50000;
  const xml = Array.from({ length: count }, (_, i) => record('service-' + i, 1, i % 2 ? 2 : 4)).join('\n');
  const r = await processLogFile(new File([xml], 'events.xml'));
  expect(r.windowsEventXml).toMatchObject({ events: count, errors: count / 2, providers: { tracked: 500, omitted: count - 500 } });
  expect(r.windowsEventXml?.providers.groups).toHaveLength(12);
  expect(r.entries).toHaveLength(25);
  expect(r.temporal?.totalDated).toBe(count);
}, 15000);

it('rejects ordinary .xml files and incomplete documents', async () => {
  await expect(processLogFile(new File(['<settings/>'], 'settings.xml'))).rejects.toThrow();
  await expect(processLogFile(new File([record('demo', 1, 2).slice(0, -4)], 'events.xml'))).rejects.toThrow();
});
