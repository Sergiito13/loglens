import { NGINX_PROBLEM_PATTERNS } from '../logs/analysis/nginxProblemPatterns';
import type { NginxProblemId } from '../logs/analysis/nginxProblemPatterns';
import { parseNginxErrorLine } from '../logs/parsers/nginxError.parser';

export interface MatchQuery {
  problem: NginxProblemId | null;
  text: string;
  level: string;
}

/** Physical line numbers, in file order. No message bodies are retained. */
export async function scanMatches(
  file: Blob,
  query: MatchQuery,
  progress?: (bytes: number) => void,
  chunkBytes = 256 * 1024,
): Promise<number[]> {
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > 1024 * 1024) {
    throw new RangeError('Invalid chunk size');
  }
  const decoder = new TextDecoder('utf-8');
  const matches: number[] = [];
  const needle = query.text.trim().toLowerCase();
  let pending = '';
  let number = 0;
  const visit = (raw: string) => {
    number++;
    if (needle && !raw.toLowerCase().includes(needle)) return;
    if (query.problem !== null || query.level !== 'all') {
      const entry = parseNginxErrorLine(raw, number);
      if (!entry || (query.level !== 'all' && entry.level !== query.level)) return;
      if (query.problem !== null && NGINX_PROBLEM_PATTERNS.find(({ test }) => test.test(entry.message))?.id !== query.problem) return;
    }
    matches.push(number);
  };
  const consume = (decoded: string, final = false) => {
    const text = pending + decoded;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== '\r' && text[i] !== '\n') continue;
      if (text[i] === '\r' && i === text.length - 1 && !final) break;
      if (i - start > 1024 * 1024) throw new RangeError('Línea demasiado larga para analizar.');
      visit(text.slice(start, i));
      if (text[i] === '\r' && text[i + 1] === '\n') i++;
      start = i + 1;
    }
    pending = text.slice(start);
    if (pending.length > 1024 * 1024) throw new RangeError('Línea demasiado larga para analizar.');
    if (final && pending.length) visit(pending);
  };
  for (let offset = 0; offset < file.size; offset += chunkBytes) {
    const bytes = await file.slice(offset, offset + chunkBytes).arrayBuffer();
    consume(decoder.decode(bytes, { stream: true }));
    progress?.(offset + bytes.byteLength);
  }
  consume(decoder.decode(), true);
  return matches;
}

export function containsLine(lines: readonly number[], line: number): boolean {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (lines[mid] < line) low = mid + 1;
    else high = mid;
  }
  return lines[low] === line;
}

export type MatchBlock = { kind: 'line'; number: number } | { kind: 'gap'; first: number; last: number };
export const MATCH_PAGE_SIZE = 40;

/** Each physical line belongs to exactly one match page, including its context. */
export function buildMatchPage(matches: readonly number[], offset: number, totalLines: number): MatchBlock[] {
  if (offset >= matches.length) return [];
  const end = Math.min(matches.length, offset + MATCH_PAGE_SIZE);
  let cursor = offset === 0 ? 1 : matches[offset - 1] + 1;
  const blocks: MatchBlock[] = [];
  for (let i = offset; i < end; i++) {
    const number = matches[i];
    if (cursor < number) blocks.push({ kind: 'gap', first: cursor, last: number - 1 });
    blocks.push({ kind: 'line', number });
    cursor = number + 1;
  }
  if (end === matches.length && cursor <= totalLines) blocks.push({ kind: 'gap', first: cursor, last: totalLines });
  return blocks;
}

export function matchDensity(matches: readonly number[], totalLines: number, bins = 80): number[] {
  const counts = Array<number>(bins).fill(0);
  if (totalLines === 0) return counts;
  for (const line of matches) counts[Math.min(bins - 1, Math.floor((line - 1) / totalLines * bins))]++;
  return counts;
}
