export type PrintBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'item'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] };
export interface PrintSection { title: string; blocks: PrintBlock[] }
export interface PrintModel {
  title: string;
  warning: string;
  metrics: { label: string; value: string }[];
  sections: PrintSection[];
}

/** Reads the small, known grammar emitted by LogLens, not arbitrary Markdown/HTML.
 * Input is the exact reviewed serialized report (redacted for the anonymous route).
 * Unsupported lines remain literal text, never become links or scripts.
 */
const unescapeText = (value: string) => value.replace(/\\([\\`*_[\]{}()#+!|<>~&@:.])/gu, '$1');

function tableCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null;
  const cells: string[] = [];
  let cell = '';
  for (let i = 1; i < trimmed.length - 1; i++) {
    if (trimmed[i] === '\\' && i + 1 < trimmed.length - 1) {
      cell += trimmed[i] + trimmed[++i];
    } else if (trimmed[i] === '|') {
      cells.push(unescapeText(cell.trim())); cell = '';
    } else cell += trimmed[i];
  }
  cells.push(unescapeText(cell.trim()));
  return cells;
}

export function parsePrintReport(markdown: string): PrintModel {
  const lines = markdown.split(/\r\n|\n|\r/u);
  const model: PrintModel = { title: 'Informe de LogLens', warning: '', metrics: [], sections: [] };
  let section: PrintSection | undefined;
  const add = (block: PrintBlock) => {
    if (!section) { section = {title:'Información del análisis', blocks:[]}; model.sections.push(section); }
    section.blocks.push(block);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim() === '---') continue;
    if (line.startsWith('    ')) {
      const code = [line.slice(4)];
      while (i + 1 < lines.length && lines[i + 1].startsWith('    ')) code.push(lines[++i].slice(4));
      add({kind:'code',text:code.join('\n')}); continue;
    }
    if (line.startsWith('# ') && !model.sections.length) { model.title = unescapeText(line.slice(2)); continue; }
    if (line.startsWith('> ') && !model.sections.length && !model.warning) { model.warning=unescapeText(line.slice(2)); continue; }
    if (line.startsWith('## ')) {
      section = {title:unescapeText(line.slice(3)),blocks:[]};model.sections.push(section);continue;
    }
    const header = tableCells(line), separator = i + 1 < lines.length ? tableCells(lines[i + 1]) : null;
    if (header && separator && header.length === separator.length && separator.every(value => /^:?-{3,}:?$/u.test(value))) {
      i++;
      const rows: string[][] = [];
      while (i + 1 < lines.length) {
        const row = tableCells(lines[i + 1]);
        if (!row || row.length !== header.length) break;
        rows.push(row); i++;
      }
      add({kind:'table',head:header,rows});continue;
    }
    if (line.startsWith('- ')) {
      const value = unescapeText(line.slice(2));
      const metric = /^(Líneas físicas|Errores reconocidos): (\d+)$/u.exec(value);
      if (section?.title === 'Resumen' && metric && !model.metrics.some(item=>item.label===metric[1])) {
        model.metrics.push({label:metric[1],value:metric[2]});continue;
      }
      add({kind:'item',text:value});continue;
    }
    add({kind:'paragraph',text:unescapeText(line)});
  }
  return model;
}

export const PRINT_REPORT_CSS = `
@page {
  size: A4 portrait; margin: 15mm 15mm 18mm;
  @bottom-left { content: "LOGLENS · INFORME LOCAL"; color:#667085; font: 8pt system-ui; }
  @bottom-right { content: "Página " counter(page) " / " counter(pages); color:#667085; font: 8pt system-ui; }
}
* { box-sizing:border-box; }
html { color:#172033; background:#fff; font:10pt/1.5 system-ui, sans-serif; }
body { margin:0; color:#172033; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
.report-header { border-top:5px solid #6f36c5; padding:16px 0 15px; border-bottom:1px solid #d5d9e3; break-inside:avoid; }
.brand { display:flex; gap:9px; align-items:center; font-size:19pt; font-weight:800; letter-spacing:-.7px; color:#261649; }
.brand-icon { display:inline-flex; gap:2px; align-items:center; height:21px; }
.brand-icon i { display:block; width:4px; background:#7b3ed3; border-radius:3px; height:13px; }
.brand-icon i:nth-child(2) {height:21px;background:#a655d7;}
.brand-icon i:nth-child(3) {height:9px;background:#bc6cdb;}
.eyebrow { font-size:8pt; font-weight:750; letter-spacing:1.6px; color:#6f36c5; margin:13px 0 4px; }
h1 { font-size:23pt; line-height:1.16; color:#271b49; margin:0 0 4px; overflow-wrap:anywhere; }
.subtitle { margin:4px 0 0;color:#50596c;font-size:9pt; }
.warning { border-left:3px solid #986316; padding:9px 12px; background:#fff7e6; color:#5f3d09; margin:12px 0; font-size:9pt; break-inside:avoid; overflow-wrap:anywhere; }
.metrics { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin:16px 0; break-inside:avoid; }
.metric { border:1px solid #ddd6ed; border-left:4px solid #6f36c5; background:#f7f3ff; border-radius:6px; padding:12px 14px; }
.metric span { display:block;font-size:9pt;color:#55536b;font-weight:650; }
.metric strong { display:block;margin-top:3px;font-size:23pt;line-height:1.2;color:#332163;overflow-wrap:anywhere; }
section { margin:16px 0 12px; }
.section-compact {break-inside:avoid;}
h2 { color:#34225c; font-size:14pt; line-height:1.3; border-bottom:1px solid #e1dceb; padding-bottom:6px; margin:0 0 10px; break-after:avoid; overflow-wrap:anywhere; }
p { margin:7px 0; overflow-wrap:anywhere; widows:2; orphans:2; }
.data-row { display:grid;grid-template-columns:minmax(0,34%) minmax(0,66%);border-bottom:1px solid #edf0f5;padding:6px 9px;gap:6px; break-inside:avoid; }
.data-row strong {color:#454b60;font-size:9pt;overflow-wrap:anywhere;}
.data-row span {overflow-wrap:anywhere;min-width:0;}
.data-row:nth-child(even) {background:#f8f9fc;}
table {width:100%;border-collapse:collapse;table-layout:fixed;margin:12px 0;font-size:9pt; }
thead {display:table-header-group;}
th {text-align:left;background:#ece6f7;color:#372464;font-weight:750;padding:8px 10px;border-bottom:1px solid #c9bcdf; }
th,td {overflow-wrap:anywhere;vertical-align:top;}
td {padding:8px 10px;border-bottom:1px solid #e6e9f0;}
tr {break-inside:avoid;}
tbody tr:nth-child(even) {background:#f8f9fc;}
.count-cell {display:flex;align-items:center;gap:8px;}
.bar-track {display:flex;align-items:center;height:8px;flex:1;background:#e7e4f0;border-radius:4px;overflow:hidden;}
.bar-fill {display:block;height:8px;background:#7251bd;border-radius:3px;}
.count-value {font-variant-numeric:tabular-nums; min-width:2.6em;text-align:right;font-weight:700;color:#34225c;}
.chart-note {font-size:8pt;color:#596174;margin-top:-5px;}
pre { margin:10px 0;padding:10px 12px;border:1px solid #dedde7;border-left:3px solid #8061b7;border-radius:4px;background:#f7f8fb;color:#21324a;font:8.5pt/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;widows:2;orphans:2; }
.report-footer {font-size:8pt;color:#596174;border-top:1px solid #d5d9e3;padding-top:8px;margin-top:20px;break-inside:avoid;}
@media screen { body {max-width:180mm;margin:16px auto;padding:10px 14px; } }
`;

/** All dynamic values are assigned via textContent; no log-supplied HTML, links, CSS or resources. */
export function renderPrintReport(doc: Document, markdown: string, title: 'Informe de LogLens' | 'Informe redactado de LogLens') {
  const model = parsePrintReport(markdown);
  // Recognize only the fixed preset headings; document and iframe titles remain generic.
  const heading = model.title === 'Informe ejecutivo de LogLens' || model.title === 'Informe de incidentes de LogLens' ? model.title : title;
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] => {
    const node=doc.createElement(tag);if(text !== undefined)node.textContent=text;if(className)node.className=className;return node;
  };
  doc.documentElement.lang='es';
  doc.title=title;
  const style=element('style',PRINT_REPORT_CSS);doc.head.append(style);
  const header=element('header',undefined,'report-header');
  const brand=element('div',undefined,'brand');
  const icon=element('span',undefined,'brand-icon');icon.setAttribute('aria-hidden','true');icon.append(element('i'),element('i'),element('i'));
  brand.append(icon,element('span','LogLens'));
  header.append(brand,element('p',title==='Informe redactado de LogLens'?'EXPORTACIÓN REDACTADA · LOCAL':'ANÁLISIS DE REGISTROS · LOCAL','eyebrow'),element('h1',heading),element('p','Resultados del análisis · formato A4','subtitle'));
  const main=element('main');
  if(model.warning)main.append(element('p',model.warning,'warning'));
  if(model.metrics.length){
    const cards=element('div',undefined,'metrics');
    for(const metric of model.metrics){const card=element('div',undefined,'metric');card.append(element('span',metric.label),element('strong',metric.value));cards.append(card);}
    main.append(cards);
  }
  for(const section of model.sections){
    const compact=section.title==='Error principal' && section.blocks.every(block=>block.kind==='item'||block.kind==='paragraph') && section.blocks.reduce((sum,block)=>sum+('text' in block?block.text.length:0),0)<1400;
    const container=element('section',undefined,compact?'section-compact':undefined);
    container.append(element('h2',section.title));
    for(const block of section.blocks){
      if(block.kind==='code')container.append(element('pre',block.text));
      else if(block.kind==='paragraph')container.append(element('p',block.text));
      else if(block.kind==='item'){
        const colon=block.text.indexOf(': ');
        if(colon < 1)container.append(element('p',block.text));
        else {const row=element('div',undefined,'data-row');row.append(element('strong',block.text.slice(0,colon)),element('span',block.text.slice(colon+2)));container.append(row);}
      } else {
        const table=element('table'), thead=element('thead'), headRow=element('tr'), tbody=element('tbody');
        for(const cell of block.head)headRow.append(element('th',cell));thead.append(headRow);table.append(thead);
        const counts = block.rows.map(row => /^\d+$/u.test(row[1]??'')?Number(row[1]):NaN);
        const useBars = block.head.length===2 && block.head[0]==='Nivel / estado'&&block.head[1]==='Registros'&&counts.length>0&&counts.every(n=>Number.isSafeInteger(n)&&n>=0)&&counts.some(n=>n>0);
        const max=useBars?counts.reduce((largest,value)=>Math.max(largest,value),0):1;
        for(const [index,row] of block.rows.entries()){
          const tr=element('tr');
          row.forEach((value,i)=>{
            const cell=element('td');
            if(useBars&&i===1){
              const count=element('div',undefined,'count-cell'),track=element('span',undefined,'bar-track'),bar=element('span',undefined,'bar-fill');
              track.setAttribute('aria-hidden','true');bar.style.width=(counts[index]/max*100)+'%';track.append(bar);count.append(track,element('span',value,'count-value'));cell.append(count);
            } else cell.textContent=value;
            tr.append(cell);
          });
          tbody.append(tr);
        }
        table.append(tbody);container.append(table);
        if(useBars)container.append(element('p','Barras relativas al mayor recuento de esta tabla; las cifras son los recuentos exactos.','chart-note'));
      }
    }
    main.append(container);
  }
  doc.body.replaceChildren(header,main,element('footer','Preparado localmente por LogLens. El navegador permite guardar esta impresión como PDF.','report-footer'));
}
