import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { traefikRow } from '../../../../core/logs/parsers/fixtures/traefikAccessFixture';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';

it('renders Traefik metrics and escapes untrusted strings without showing query values', async () => {
  const file = new File([traefikRow({
    RequestPath: '/<script>?value=synthetic-secret', ServiceName: '<img>',
    DownstreamStatus: 503, OriginStatus: 0,
  })], 'access.ndjson');
  const result = await processLogFile(file);
  const props: DashboardProps = { file, result, session: {} as DashboardProps['session'], onNewFile: vi.fn() };
  const rendered = renderToStaticMarkup(<DashboardScreen {...props} />);
  expect(rendered).toContain('HTTP 5xx al cliente');
  expect(rendered).toContain('HTTP 5xx al hacer proxy');
  expect(rendered).toContain('Latencia p95 por servicio');
  expect(rendered).toContain('Línea 1');
  expect(rendered).toContain('/&lt;script&gt;');
  expect(rendered).toContain('&lt;img&gt;');
  expect(rendered).not.toContain('synthetic-secret');
  expect(rendered).not.toContain('<script>');
});
