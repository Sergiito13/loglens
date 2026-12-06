import { describe, expect, it } from 'vitest';
import { buildLineIndex, readLinePage, MAX_PREVIEW_BYTES } from './lineIndex';

describe('physical log line index', () => {
  it('handles mixed delimiters across chunk boundaries, UTF-8 and blank lines', async () => {
    const file = new Blob(['\uFEFFá\r\n\r\n中\rúltima\n']);
    const index = await buildLineIndex(file, undefined, 1);
    expect(index.lineCount).toBe(4);
    expect((await readLinePage(file, index, 1)).map((row) => row.text)).toEqual(['á', '', '中', 'última']);
  });
  it('does not create a phantom line after a trailing delimiter', async () => {
    for (const text of ['a\n', 'a\r', 'a\r\n', 'a']) {
      expect((await buildLineIndex(new Blob([text]))).lineCount).toBe(1);
    }
    expect((await buildLineIndex(new Blob([]))).lineCount).toBe(0);
  });
  it('reads physical lines beyond the retained 10,000 entries', async () => {
    const file = new Blob([Array.from({ length: 10_400 }, (_, i) => `line ${i + 1}`).join('\n')]);
    const index = await buildLineIndex(file);
    expect(index.lineCount).toBe(10_400);
    expect(await readLinePage(file, index, 10_399)).toEqual([
      { number: 10_399, text: 'line 10399', truncated: false },
      { number: 10_400, text: 'line 10400', truncated: false },
    ]);
  });
  it('bounds individual previews without cutting a UTF-8 character visibly', async () => {
    const file = new Blob(['a'.repeat(MAX_PREVIEW_BYTES - 1) + 'é']);
    const [line] = await readLinePage(file, await buildLineIndex(file), 1);
    expect(line.truncated).toBe(true);
    expect(line.text).toBe('a'.repeat(MAX_PREVIEW_BYTES - 1));
  });
  it('rejects invalid page ranges', async () => {
    const file = new Blob(['a']);
    const index = await buildLineIndex(file);
    await expect(readLinePage(file, index, 0)).rejects.toThrow(RangeError);
    await expect(readLinePage(file, index, 1, 101)).rejects.toThrow(RangeError);
  });
});
