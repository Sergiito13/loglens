import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';

describe('Syslog dashboard', () => {
  it('renders four metrics, rankings, dates and unknown priority without displaying raw messages or data', async () => {
    const file = new File([
      '<131>1 2026-12-22T13:34:56Z demo service 42 EVT [test key="PRIVATE-DEMO"] SECRET-MESSAGE\n',
      'Dec 22 13:34:57 demo daemon: legacy record\n',
    ], 'syslog');
    const result = await processLogFile(file);
    const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
    for (const label of ['Syslog', 'Eventos', 'Avisos', 'Errores', 'Hosts', 'Servicios', 'Facilities', 'Severidades', 'Abrir en el editor', 'sin prioridad', 'sin fecha absoluta']) {
      expect(html).toContain(label);
    }
    expect(html.match(/class="ll-dash-metric\b/gu)).toHaveLength(4);
    expect(html).not.toContain('PRIVATE-DEMO');
    expect(html).not.toContain('SECRET-MESSAGE');
  });
});

it('does not chart undated or informational events as incidents',async()=>{
 const file=new File(['<134>1 2026-12-22T13:34:56Z demo service 42 EVT - informational\nDec 22 13:34:57 demo daemon: legacy record\nbroken'],'syslog');
 const result=await processLogFile(file);
 expect(result.syslog).toMatchObject({events:2,errors:0,warnings:0,unknownPriority:1,trend:null,recent:[]});
 expect(result.invalidLines).toBe(1);
});