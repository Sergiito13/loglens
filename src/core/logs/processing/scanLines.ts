export type Anchor = { byte: number; line: number };

interface ScanOptions {
  start?: Anchor;
  end?: number;
  chunkSize?: number;
  signal?: AbortSignal;
  progress?: (end: number) => void;
}

/** Byte offsets always refer to the original UTF-8 blob, including its BOM. */
export async function scanLines(
  file: Blob,
  visit: (raw: string, line: number, byte: number) => boolean | void,
  {
    start = { line: 1, byte: 0 },
    end = file.size,
    chunkSize = 256 * 1024,
    signal,
    progress,
  }: ScanOptions = {},
) {
  let { byte, line } = start;
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  let pending = '';
  let afterCR = false;
  function append(bytes: Uint8Array, stream: boolean) {
    pending += decoder.decode(bytes, { stream });
    if (pending.length > 1024 * 1024)
      throw new RangeError('A log line exceeds the maximum supported length (1 MiB).');
  }
  function emit() {
    const raw = byte === 0 && pending.startsWith('\uFEFF') ? pending.slice(1) : pending;
    pending = '';
    return visit(raw, line++, byte);
  }
  for (let offset = byte; offset < end; offset += chunkSize) {
    signal?.throwIfAborted();
    const next = Math.min(end, offset + chunkSize);
    const bytes = new Uint8Array(await file.slice(offset, next).arrayBuffer());
    signal?.throwIfAborted();
    let from = 0;
    for (let i = 0; i < bytes.length; i++) {
      const current = bytes[i];
      if (afterCR && current === 10) {
        from = i + 1;
        byte = offset + from;
        afterCR = false;
        continue;
      }
      afterCR = current === 13;
      if (!afterCR && current !== 10) continue;
      append(bytes.subarray(from, i), false);
      if (emit() === false) return;
      from = i + 1;
      byte = offset + from;
    }
    append(bytes.subarray(from), next < end);
    progress?.(next);
    signal?.throwIfAborted();
  }
  if (pending) emit();
}
