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
it('offers original and anonymous CSV paths in the report menu', () => {
  const html = renderToStaticMarkup(<ReportContext.Provider value={vi.fn()}><ReportButton /></ReportContext.Provider>);
  expect(html).toContain('Exportar tablas CSV');
  expect(html).toContain('Exportar CSV anonimizado');
});

it('offers original and anonymous interactive HTML in the report menu', () => {
  const html = renderToStaticMarkup(<ReportContext.Provider value={vi.fn()}><ReportButton /></ReportContext.Provider>);
  expect(html).toContain('Exportar informe HTML');
  expect(html).toContain('Exportar HTML anonimizado');
});