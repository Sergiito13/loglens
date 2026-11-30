import { NGINX_PROBLEM_PATTERNS } from '../../../core/logs/analysis/nginxProblemPatterns';
import type { NginxProblemId } from '../../../core/logs/analysis/nginxProblemPatterns';

interface Token { start: number; end: number; kind: string; priority: number }
const syntax: readonly [RegExp, string][] = [
  [/\b\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}\b/g, 'date'],
  [/\[(?:debug|info|notice|warn|error|crit|alert|emerg)\]/g, 'level'],
  [/\b\d+#\d+\b|\*\d+/g, 'id'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, 'ip'],
  [/\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|CONNECT|TRACE)\b/g, 'method'],
  [/(?:https?:\/\/[^\s",]+|\/[\w./?&=%~:@+-]+)/g, 'path'],
];

/** Render the original text as React spans, never as HTML. */
export function LogSyntax({ text, problem, query }: { text: string; problem?: NginxProblemId; query: string }) {
  const tokens: Token[] = [];
  const add = (regex: RegExp, kind: string, priority: number) => {
    for (const match of text.matchAll(regex)) {
      if (match.index === undefined || !match[0].length) continue;
      tokens.push({ start: match.index, end: match.index + match[0].length, kind: kind === 'level' ? `level-${match[0].slice(1, -1)}` : kind, priority });
    }
  };
  for (const [regex, kind] of syntax) add(regex, kind, 1);
  const pattern = NGINX_PROBLEM_PATTERNS.find((item) => item.id === problem);
  if (pattern) add(new RegExp(pattern.test.source, 'gi'), 'problem', 3);
  if (query.trim()) add(new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'search', 4);
  // Higher-priority highlights win; splitting syntax tokens preserves every character.
  const events = tokens.flatMap((token) => [{ pos: token.start, start: true, token }, { pos: token.end, start: false, token }]).sort((a, b) => a.pos - b.pos);
  const active = new Set<Token>();
  const pieces: { start: number; end: number; kind?: string }[] = [];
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
  return <>{pieces.map(({ start, end, kind }) => <span key={start} className={kind ? `ll-editor-token--${kind}` : undefined}>{text.slice(start, end)}</span>)}</>;
}
