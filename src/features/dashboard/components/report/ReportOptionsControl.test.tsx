import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { reportPreset } from '../../../../core/logs/report/reportOptions';
import { ReportOptionsControl } from './ReportOptionsControl';

it('presents a native labelled preset selector and individually labelled section checkboxes',()=>{
  const change=vi.fn();
  const html=renderToStaticMarkup(<ReportOptionsControl options={reportPreset('incident')} onChange={change}/>);
  expect(html).toContain('Tipo de informe');
  for(const label of ['Ejecutivo breve','Técnico detallado','Incidentes','Cronología de intervalos','Prioridades de revisión','Contexto y líneas físicas']) expect(html).toContain(label);
  expect(html).toContain('Resumen obligatorio');
  expect(html).toContain('value="incident" selected=""');
  expect(change).not.toHaveBeenCalled();
});
it('does not expose incident-only controls in the default technical report',()=>{
  const html=renderToStaticMarkup(<ReportOptionsControl options={reportPreset('technical')} onChange={()=>{}}/>);
  expect(html).not.toContain('Cronología de intervalos');
  expect(html).not.toContain('Prioridades de revisión');
  expect(html).toContain('value="technical" selected=""');
});
