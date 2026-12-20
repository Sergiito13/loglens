import type { EditorAdapter, EditorInspection } from './adapters/types';
import type { ExplorerLine } from './types';

/** Inspect only complete records with the selected format's parser. */
export function inspectLogLine(
  row: ExplorerLine | null,
  adapter: Pick<EditorAdapter, 'parser' | 'inspect'> | undefined,
): EditorInspection | null {
  if (!row || row.truncated || !adapter) return null;
  if (row.inspection) return row.inspection;
  const entry = adapter.parser.parseLine(row.text, row.number);
  return entry ? adapter.inspect(entry) : null;
}
