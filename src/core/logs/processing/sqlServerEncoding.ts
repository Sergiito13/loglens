import { xmlEncoding } from '../parsers/windowsEventXmlSyntax';

export async function sqlServerTextFile(file: Blob, signal?: AbortSignal): Promise<Blob> {
  const beginning = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const encoding = xmlEncoding(beginning);
  if (encoding === 'utf-8') return file;
  if (file.size > 32 * 1024 * 1024) throw new RangeError('ERRORLOG UTF-16 supera 32 MiB; convierte una copia a UTF-8.');
  signal?.throwIfAborted();
  const raw = await file.arrayBuffer();
  signal?.throwIfAborted();
  const text = new TextDecoder(encoding, { fatal: true }).decode(raw);
  return file instanceof File ? new File([text], file.name, { lastModified: file.lastModified }) : new Blob([text]);
}
