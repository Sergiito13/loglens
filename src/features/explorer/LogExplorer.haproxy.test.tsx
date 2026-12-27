import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LogExplorer } from './LogExplorer';
import { haproxyRows } from '../../core/logs/parsers/fixtures/haproxyHttpFixture';

it('renders all exact HAProxy controls with their dashboard opening filters', () => {
  const file = new File([haproxyRows.join('\n')], 'haproxy.log');
  const html = renderToStaticMarkup(<LogExplorer file={file} format="HAProxy HTTP" formatId="haproxy-http" problem={null}
    initialFilters={{ haproxyBackend: 'web', haproxyServer: 'srv2', haproxyStatus: '503' }} totalRecords={4} onBack={() => {}} />);
  expect(html).toMatch(/<input[^>]*aria-label="Backend exacto"[^>]*value="web"[^>]*>/u);
  expect(html).toMatch(/<input[^>]*aria-label="Servidor exacto"[^>]*value="srv2"[^>]*>/u);
  expect(html).toMatch(/<input[^>]*aria-label="Estado HTTP \(exacto o familia\) exacto"[^>]*value="503"[^>]*>/u);
  expect(html).toContain('Frontend exacto');
  expect(html).toContain('Terminación exacto');
});
