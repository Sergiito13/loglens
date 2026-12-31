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
    doc.title = title;
    const style = doc.createElement('style');
    style.textContent = '@page { margin: 16mm; } body { margin: 0; color: #141414; } h1 { font: bold 20px system-ui; } pre { font: 10pt/1.5 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }';
    doc.head.append(style);
    const heading = doc.createElement('h1');
    heading.textContent = title;
    const content = doc.createElement('pre');
    content.textContent = text;
    doc.body.replaceChildren(heading, content);
    view.addEventListener('afterprint', () => frame.remove(), { once: true });
    view.focus();
    view.print();
    window.setTimeout(() => frame.remove(), 300000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
