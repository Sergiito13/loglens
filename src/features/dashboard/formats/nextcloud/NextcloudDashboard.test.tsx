import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { nextcloudLine } from '../../../../core/logs/parsers/fixtures/nextcloudFixture';

describe('Nextcloud dashboard', () => {
  it('shows the four metrics, timeline and ranking without printing private record contents', async () => {
    const file = new File([
      nextcloudLine({ url: '/remote.php/dav/?secret=TOKEN-DEMO', user: 'USER-DEMO', remoteAddr: '192.0.2.1', time: 'Local sin zona' }),
      '\n', nextcloudLine({ level: 2, app: 'files' }),
    ], 'nextcloud.log');
    const result = await processLogFile(file);
    const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={() => {}} />);
    for (const text of ['Nextcloud', 'Eventos', 'Avisos', 'Errores', 'Apps afectadas', 'Qué está fallando',
      'Abrir en el editor', 'eventos sin fecha con zona verificable', 'OCP\\Lock\\LockedException']) expect(html).toContain(text);
    expect(html.match(/class="ll-dash-metric\b/gu)).toHaveLength(4);
    expect(html).not.toContain('TOKEN-DEMO');
    expect(html).not.toContain('USER-DEMO');
    expect(html).not.toContain('192.0.2.1');
    expect(html).not.toContain('<dialog');
  });
});
