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

