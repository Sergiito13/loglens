import type { EditorAdapter, EditorSyntaxRule } from './adapters/types';

interface Token { start: number; end: number; kind: string; priority: number }
export interface HighlightPiece { start: number; end: number; kind?: string }

type HighlightConfig = Pick<EditorAdapter, 'syntax' | 'problems'>;

/** Resolve format syntax, selected problem and literal search without altering the raw text. */
export function highlightLog(
  text: string,
  adapter: HighlightConfig | undefined,
  problem: string | undefined,
  query: string,
): HighlightPiece[] {
  const tokens: Token[] = [];
  const add = (pattern: RegExp, kind: EditorSyntaxRule['kind'], priority: number) => {
    // Clone each expression: global matching must not share lastIndex across rows.
    const regex = new RegExp(pattern.source, pattern.global ? pattern.flags : `${pattern.flags}g`);
    for (const match of text.matchAll(regex)) {
      if (match.index === undefined || !match[0].length) continue;
      tokens.push({ start: match.index, end: match.index + match[0].length, kind: typeof kind === 'function' ? kind(match) : kind, priority });
    }
  };
  for (const rule of adapter?.syntax ?? []) add(rule.pattern, rule.kind, 1);
  const pattern = adapter?.problems.find((item) => item.id === problem);
  if (pattern) add(pattern.test, 'problem', 3);
  if (query.trim()) add(new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'search', 4);
  // Higher-priority highlights win; splitting syntax tokens preserves every character.
  const events = tokens.flatMap((token) => [{ pos: token.start, start: true, token }, { pos: token.end, start: false, token }]).sort((a, b) => a.pos - b.pos);
  const active = new Set<Token>();
  const pieces: HighlightPiece[] = [];
  let cursor = 0;
  for (const event of events) {
    if (event.pos > cursor) {
      let best: Token | undefined;
      for (const token of active) if (!best || token.priority > best.priority) best = token;
      pieces.push({ start: cursor, end: event.pos, kind: best?.kind });
      cursor = event.pos;
    }
    if (event.start) active.add(event.token);
    else active.delete(event.token);
  }
  if (cursor < text.length) pieces.push({ start: cursor, end: text.length });
  return pieces;
}
