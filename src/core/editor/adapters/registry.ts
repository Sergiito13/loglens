import { nginxErrorEditorAdapter } from './nginxError.adapter';
import type { EditorAdapter } from './types';

const adapters: ReadonlyMap<string, EditorAdapter> = new Map([
  [nginxErrorEditorAdapter.format, nginxErrorEditorAdapter],
]);

/** Use stable detector identifiers, never translated display names. */
export function getEditorAdapter(format: string): EditorAdapter {
  const adapter = adapters.get(format);
  if (!adapter) throw new Error(`El explorador aún no admite el formato: ${format}`);
  return adapter;
}
