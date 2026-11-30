/** Byte-based index for UTF-8 logs. Physical lines include blank and invalid records. */
export const CHECKPOINT_INTERVAL = 128;
const CHUNK_BYTES = 256 * 1024;
export const MAX_PREVIEW_BYTES = 16 * 1024;
export const MAX_PAGE_LINES = 100;

export interface LineIndex {
  lineCount: number;
  checkpoints: number[];
}

export interface EditorLine {
  number: number;
  text: string;
  truncated: boolean;
}

/** Scan LF, CRLF and CR, including delimiters split across chunks. */
async function scan(
  file: Blob,
  start: number,
  visit: (from: number, to: number) => boolean | void,
  progress?: (bytes: number) => void,
  chunkBytes = CHUNK_BYTES,
): Promise<void> {
  let lineStart = start;
  let pendingCR = false;
  for (let offset = start; offset < file.size; offset += chunkBytes) {
    const bytes = new Uint8Array(await file.slice(offset, offset + chunkBytes).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) {
      const pos = offset + i;
      const byte = bytes[i];
      if (pendingCR) {
        pendingCR = false;
        if (visit(lineStart, pos - 1) === false) return;
        lineStart = byte === 10 ? pos + 1 : pos;
        if (byte === 10) continue;
      }
      if (byte === 13) {
        pendingCR = true;
      } else if (byte === 10) {
        if (visit(lineStart, pos) === false) return;
        lineStart = pos + 1;
      }
    }
    progress?.(offset + bytes.length);
  }
  if (pendingCR) visit(lineStart, file.size - 1);
  else if (lineStart < file.size) visit(lineStart, file.size);
}

export async function buildLineIndex(
  file: Blob,
  progress?: (bytes: number) => void,
  chunkBytes = CHUNK_BYTES,
): Promise<LineIndex> {
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > 1024 * 1024) {
    throw new RangeError('Invalid chunk size');
  }
  const checkpoints: number[] = [];
  let lineCount = 0;
  await scan(file, 0, (from) => {
    if (lineCount % CHECKPOINT_INTERVAL === 0) checkpoints.push(from);
    lineCount++;
  }, progress, chunkBytes);
  return { lineCount, checkpoints };
}

export async function readLinePage(
  file: Blob,
  index: LineIndex,
  first: number,
  count = MAX_PAGE_LINES,
): Promise<EditorLine[]> {
  if (!Number.isSafeInteger(first) || first < 1 || !Number.isSafeInteger(count) || count < 1 || count > MAX_PAGE_LINES) {
    throw new RangeError('Invalid page range');
  }
  if (first > index.lineCount) return [];
  const checkpoint = Math.floor((first - 1) / CHECKPOINT_INTERVAL);
  let number = checkpoint * CHECKPOINT_INTERVAL + 1;
  const ranges: { number: number; from: number; to: number }[] = [];
  await scan(file, index.checkpoints[checkpoint], (from, to) => {
    if (number >= first) ranges.push({ number, from, to });
    number++;
    return ranges.length < count;
  });
  return Promise.all(ranges.map(async ({ number, from, to }) => {
    const end = Math.min(to, from + MAX_PREVIEW_BYTES);
    const bytes = await file.slice(from, end).arrayBuffer();
    // Streaming decode avoids a replacement character for a truncated UTF-8 suffix.
    const text = new TextDecoder('utf-8', { ignoreBOM: from !== 0 }).decode(bytes, { stream: end < to });
    return { number, text, truncated: end < to };
  }));
}

/** Read only requested physical lines, grouped by sparse checkpoint. */
export async function readSelectedLines(file: Blob, index: LineIndex, numbers: readonly number[]): Promise<EditorLine[]> {
  const groups = new Map<number, number[]>();
  for (const number of numbers) {
    if (!Number.isSafeInteger(number) || number < 1 || number > index.lineCount) throw new RangeError('Invalid line number');
    const checkpoint = Math.floor((number - 1) / CHECKPOINT_INTERVAL);
    const group = groups.get(checkpoint) ?? [];
    group.push(number);
    groups.set(checkpoint, group);
  }
  const ranges: { number: number; from: number; to: number }[] = [];
  for (const [checkpoint, group] of groups) {
    const wanted = new Set(group);
    let number = checkpoint * CHECKPOINT_INTERVAL + 1;
    await scan(file, index.checkpoints[checkpoint], (from, to) => {
      if (wanted.delete(number)) ranges.push({ number, from, to });
      number++;
      return wanted.size > 0;
    });
  }
  const rows = await Promise.all(ranges.map(async ({ number, from, to }) => {
    const end = Math.min(to, from + MAX_PREVIEW_BYTES);
    const bytes = await file.slice(from, end).arrayBuffer();
    return { number, text: new TextDecoder('utf-8', { ignoreBOM: from !== 0 }).decode(bytes, { stream: end < to }), truncated: end < to };
  }));
  return rows.sort((a, b) => a.number - b.number);
}
