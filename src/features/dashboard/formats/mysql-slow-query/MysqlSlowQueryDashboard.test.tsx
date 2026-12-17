import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';

it('routes native slow logs into a dashboard with rankings and source navigation', async () => {
  const file = new File([[
    '# Time: 2026-12-17T10:00:31.123456Z', '# User@Host: app[app] @ localhost [::1] Id: 42',
    '# Query_time: 0.500000 Lock_time: 0.000002 Rows_sent: 2 Rows_examined: 4242',
    'SET timestamp=1797501630;', "SELECT 'private-value' FROM entries;",
  ].join('\n')], 'slow.log');
  const result = await processLogFile(file);
  const props: DashboardProps = { file, result, session: {} as DashboardProps['session'], onNewFile: vi.fn() };
  const rendered = renderToStaticMarkup(<DashboardScreen {...props} />);
  expect(rendered).toContain('MySQL / Slow Query Log');
  expect(rendered).toContain('Consultas con más tiempo acumulado');
  expect(rendered).toContain('SELECT ? FROM entries');
  expect(rendered).toContain('Línea 1');
  expect(rendered).toContain('0,5 s');
  expect(rendered).not.toContain('private-value');
});
