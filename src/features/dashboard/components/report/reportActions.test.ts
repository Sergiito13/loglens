import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyMarkdown, downloadMarkdown, markdownFilename, printReport } from './reportActions';

afterEach(() => vi.unstubAllGlobals());

describe('local report exports', () => {
  it('copies the exact Markdown and propagates clipboard failures', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await copyMarkdown('# Report', { writeText });
    expect(writeText).toHaveBeenCalledWith('# Report');
    await expect(copyMarkdown('# Report', { writeText: vi.fn().mockRejectedValue(new Error('Denied')) })).rejects.toThrow('Denied');
  });

  it('downloads the Markdown blob with a safe .md filename and releases the URL', async () => {
    const anchor = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const append = vi.fn();
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:local');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('document', { createElement: vi.fn(() => anchor), body: { append } });
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    vi.stubGlobal('window', { setTimeout: (callback: () => void) => callback() });
    downloadMarkdown('# hola', '../my file.log');
    const blob = createObjectURL.mock.calls[0][0];
    expect(await blob.text()).toBe('# hola');
    expect(blob.type).toBe('text/markdown;charset=utf-8');
    expect(anchor.download).toBe(markdownFilename('../my file.log'));
    expect(anchor.download.endsWith('.md')).toBe(true);
    expect(anchor.click).toHaveBeenCalledOnce();
    expect(anchor.remove).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local');
  });
});


it('prints a structured, isolated report with a generic title and no injected markup', () => {
  type Node = {tag:string;textContent:string;className:string;children:Node[];style:{width?:string};append:(...children:Node[])=>void;setAttribute: ReturnType<typeof vi.fn>};
  const elements: Node[] = [];
  const doc = { title: '', documentElement:{lang:''}, head:{append:vi.fn()},body:{replaceChildren:vi.fn()},
    createElement: (tag: string) => {
      const node:Node={tag,textContent:'',className:'',children:[],style:{},append:(...children)=>node.children.push(...children),setAttribute:vi.fn()};elements.push(node);return node;
    }};
  const view = { print: vi.fn(), focus: vi.fn(), addEventListener: vi.fn() };
  const frame = { title:'', setAttribute:vi.fn(), style:{cssText:''}, contentDocument:doc,contentWindow:view,remove:vi.fn() };
  vi.stubGlobal('document', {createElement:vi.fn(() => frame), body:{append:vi.fn()}});
  vi.stubGlobal('window', {setTimeout:vi.fn()});
  const safe = '# Informe de LogLens\n## Resumen\n- Líneas físicas: 42\n## Contexto\n    redacted <img src="https://invalid.example/private">';
  printReport(safe, 'Informe redactado de LogLens');
  expect(doc.title).toBe('Informe redactado de LogLens');
  expect(elements.find(element=>element.tag==='pre')?.textContent).toBe('redacted <img src="https://invalid.example/private">');
  expect(elements.some(element=>['img','a','script','link'].includes(element.tag))).toBe(false);
  expect(elements.find(element=>element.className==='metric')?.children.map(node=>node.textContent)).toEqual(['Líneas físicas','42']);
  expect(doc.body.replaceChildren).toHaveBeenCalledOnce();
  expect(frame.setAttribute).toHaveBeenCalledWith('sandbox','allow-same-origin allow-modals');
  expect(view.print).toHaveBeenCalledOnce();
  elements.length = 0;
  printReport('# Informe de incidentes de LogLens\n## Resumen', 'Informe redactado de LogLens');
  expect(doc.title).toBe('Informe redactado de LogLens');
  expect(elements.find(element=>element.tag==='h1')?.textContent).toBe('Informe de incidentes de LogLens');
  elements.length = 0;
  printReport('# Informe ejecutivo de LogLens\n## Resumen', 'Informe de LogLens');
  expect(doc.title).toBe('Informe de LogLens');
  expect(elements.find(element=>element.tag==='h1')?.textContent).toBe('Informe ejecutivo de LogLens');
  elements.length = 0;
  printReport('# private-client.log\n## Resumen', 'Informe redactado de LogLens');
  expect(elements.find(element=>element.tag==='h1')?.textContent).toBe('Informe redactado de LogLens');
});