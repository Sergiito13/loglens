import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';

it('renders the journal dashboard with service, boot, timeline and editor entry point', async () => {
  const file = new File([JSON.stringify({
    __REALTIME_TIMESTAMP: '1797336000123456', __CURSOR: 's=a;i=42',
    _BOOT_ID: '29ff28dbaa864c38afa6bf7d4f4ceef7', PRIORITY: '3',
    _SYSTEMD_UNIT: 'backup.service', MESSAGE: 'Falló la copia',
  })], 'journal.jsonl');
  const result = await processLogFile(file);
  const props: DashboardProps = { file, result, session: {} as DashboardProps['session'], onNewFile: vi.fn() };
  const rendered = renderToStaticMarkup(<DashboardScreen {...props} />);
  expect(rendered).toContain('systemd / Journal JSON');
  expect(rendered).toContain('backup.service');
  expect(rendered).toContain('29ff28dbaa864c38afa6bf7d4f4ceef7');
  expect(rendered).toContain('Línea 1');
  expect(rendered).toContain('Ver datos del gráfico');
  expect(rendered).toContain('Abrir en el editor');
  expect(rendered).not.toContain('Formato sin dashboard');
});
