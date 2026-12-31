import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { ReportContext } from './ReportContext';
import { ReportButton } from './ReportButton';

it('renders primary original report and a closed accessible dropdown for direct anonymized generation', () => {
  const open = vi.fn();
  const html = renderToStaticMarkup(<ReportContext.Provider value={open}><ReportButton /></ReportContext.Provider>);
  expect(html).toContain('Generar informe');
  expect(html).toContain('Generar informe anonimizado');
  expect(html).toContain('aria-label="Opciones de informe"');
  expect(html).toContain('<details');
  expect(open).not.toHaveBeenCalled();
});
