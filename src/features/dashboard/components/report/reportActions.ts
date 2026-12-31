import { renderPrintReport } from './printLayout';
export async function copyMarkdown(markdown: string, clipboard: Pick<Clipboard, 'writeText'> = navigator.clipboard) {
  await clipboard.writeText(markdown);
}

export function markdownFilename(filename: string): string {
  const clean = filename.replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/^\.+/u, '').slice(0, 100);
  return `${clean || 'loglens'}-informe.md`;
}

export function downloadMarkdown(markdown: string, filename: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = markdownFilename(filename);
  document.body.append(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}


/** Native print dialog: isolated, text-only, no HTML from the log and no network resources. */
export function printReport(text: string, title: 'Informe de LogLens' | 'Informe redactado de LogLens') {
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0';
  document.body.append(frame);
  try {
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    if (!doc || !view) throw new Error('Print document unavailable');
    renderPrintReport(doc, text, title);
    view.addEventListener('afterprint', () => frame.remove(), { once: true });
    view.focus();
    view.print();
    window.setTimeout(() => frame.remove(), 300000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
