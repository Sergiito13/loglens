import { expect, it } from 'vitest';
import { parsePrintReport, PRINT_REPORT_CSS } from './printLayout';

it('recognizes summary metrics, escaped table cells and indented context without treating log text as markup', () => {
  const report = [
    '# Informe de LogLens', '', '## Resumen', '', '- Archivo: demo.log', '- Líneas físicas: 42', '- Errores reconocidos: 3',
    '| Nivel / estado | Registros |', '| --- | ---: |', '| error\\|critical | 3 |', '| notice | 39 |',
    '## Contexto del error principal', '    > 7: <img src="https://invalid.example/a">', '    8: ## fake heading',
    '## Información específica del formato', '- No disponible: Sin fecha'
  ].join('\n');
  const model = parsePrintReport(report);
  expect(model.title).toBe('Informe de LogLens');
  expect(model.metrics).toEqual([{label:'Líneas físicas',value:'42'},{label:'Errores reconocidos',value:'3'}]);
  const table = model.sections[0].blocks.find(block => block.kind === 'table');
  expect(table).toMatchObject({kind:'table',head:['Nivel / estado','Registros'],rows:[['error|critical','3'],['notice','39']]});
  expect(model.sections[1].blocks).toContainEqual({kind:'code',text:'> 7: <img src="https://invalid.example/a">\n8: ## fake heading'});
  expect(model.sections[2].blocks).toContainEqual({kind:'item',text:'No disponible: Sin fecha'});
});

it('does not fabricate missing metrics, retains malformed or unsupported lines and preserves a privacy warning', () => {
  const model = parsePrintReport('> Exportación redactada: las reglas no garantizan anonimato.\n\n# Informe de LogLens\n## Resumen\n- Líneas físicas: Sin datos\n| no table |\n[external](https://example.test)');
  expect(model.warning).toContain('no garantizan anonimato');
  expect(model.metrics).toEqual([]);
  expect(model.sections[0].blocks).toContainEqual({kind:'item',text:'Líneas físicas: Sin datos'});
  expect(model.sections[0].blocks).toContainEqual({kind:'paragraph',text:'| no table |'});
  expect(model.sections[0].blocks).toContainEqual({kind:'paragraph',text:'[external](https://example.test)'});
  expect(PRINT_REPORT_CSS).toContain('size: A4');
  expect(PRINT_REPORT_CSS).toContain('table-header-group');
});
