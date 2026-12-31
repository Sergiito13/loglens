import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { ExportMenu } from './ExportMenu';

it('renders a closed keyboard-native choice without calling either export action', () => {
  const original = vi.fn(), anonymized = vi.fn();
  const html = renderToStaticMarkup(<ExportMenu originalLabel="Exportar original" original={original} anonymized={anonymized} />);
  expect(html).toContain('<details class="ll-export-menu">');
  expect(html).toContain('<summary');
  expect(html).toContain('Exportar original');
  expect(html).toContain('Exportar anonimizado');
  expect(original).not.toHaveBeenCalled();
  expect(anonymized).not.toHaveBeenCalled();
});
