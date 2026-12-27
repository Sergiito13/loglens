import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { WINDOWS_EVENT_NAMESPACE as NS } from '../../../../core/logs/parsers/windowsEventXmlSyntax';

it('renders the Windows dashboard with four cards and source links without leaking payload into summaries', async () => {
  const file = new File([`<Event xmlns="${NS}"><System><Provider Name="Demo"/><EventID>9</EventID><Level>2</Level><Computer>demo</Computer><Channel>System</Channel><TimeCreated SystemTime="2026-12-22T11:00:00Z"/></System><EventData><Data>PRIVATE-PAYLOAD</Data></EventData><RenderingInfo><Message>PRIVATE-MESSAGE</Message></RenderingInfo></Event>`], 'events.xml');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
  for (const label of ['Windows Event Log (XML)', 'Eventos', 'Errores', 'Avisos', 'Equipos', 'Actividad de eventos', 'Proveedores', 'Identificadores de evento', 'Canales', 'Severidades', 'Abrir en el editor', 'Primera aparición']) expect(html).toContain(label);
  expect(html.match(/class="ll-dash-metric\b/gu)).toHaveLength(4);
  expect(html).not.toContain('PRIVATE-PAYLOAD');
  expect(html).not.toContain('PRIVATE-MESSAGE');
});

it('keeps informational and malformed events separate from incident totals', async()=>{
  const xml='<Events><Event xmlns="'+NS+'"><System><Provider Name="Demo"/><EventID>9</EventID><Level>0</Level></System></Event><Event xmlns="'+NS+'"><System/></Event></Events>';
  const result=await processLogFile(new File([xml],'events.xml'));
  expect(result.windowsEventXml).toMatchObject({events:1,errors:0,warnings:0,invalidEvents:1,trend:null,recent:[]});
});