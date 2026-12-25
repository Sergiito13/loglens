import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyMarkdown, downloadMarkdown, markdownFilename } from './reportActions';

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

