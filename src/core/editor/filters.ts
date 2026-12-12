import type { LogEntry } from '../logs/parsers/types';
import type { EditorFilterDefinition, EditorFilterValues } from './adapters/types';
import type { EditorQuery } from './types';

export function hasEditorFilters(values: EditorFilterValues): boolean {
  return Object.keys(values).length > 0;
}

/** The empty UI option removes the constraint; never serialize a sentinel. */
export function updateEditorFilter(values: EditorFilterValues, id: string, value: string): EditorFilterValues {
  const next = { ...values };
  if (value === '') delete next[id];
  else return { ...next, [id]: value };
  return next;
}

/** Validate once per scan, then apply only the active predicates to parsed entries. */
export function compileEditorFilters(
  definitions: readonly EditorFilterDefinition[],
  values: EditorFilterValues,
): Array<(entry: LogEntry) => boolean> {
  return Object.entries(values).map(([id, value]) => {
    const definition = definitions.find((filter) => filter.id === id);
    if (!definition) throw new Error(`Filtro no disponible para este formato: ${id}`);
    if (!(definition.acceptsText?.(value) ?? (definition.options.some((option) => option.value === value) || definition.acceptsOption?.(value)))) {
      throw new Error(`Valor no válido para el filtro ${id}: ${value}`);
    }
    return (entry) => definition.matches(entry, value);
  });
}

/** Identical queries reuse the worker cache regardless of filter selection order. */
export function editorQueryKey(query: EditorQuery): string {
  const filters = Object.keys(query.filters).sort().map((id) => [id, query.filters[id]]);
  return JSON.stringify([query.mode, query.text.trim().toLowerCase(), filters, query.backendEndpoint ?? null]);
}
