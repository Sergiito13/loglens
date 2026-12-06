import type { EditorAdapter } from '../../../core/editor/adapters/types';
import { highlightLog } from '../../../core/editor/highlight';

/** Render the original text as React spans, never as HTML. */
export function LogSyntax({ text, adapter, problem, query }: { text: string; adapter?: EditorAdapter; problem?: string; query: string }) {
  const pieces = highlightLog(text, adapter, problem, query);
  return <>{pieces.map(({ start, end, kind }) => <span key={start} className={kind ? `ll-editor-token--${kind}` : undefined}>{text.slice(start, end)}</span>)}</>;
}
