import { buildLineIndex, readLinePage, readSelectedLines, MAX_PAGE_LINES } from '../core/editor/lineIndex';
import type { LineIndex, EditorLine } from '../core/editor/lineIndex';
import { buildMatchPage, containsLine, matchDensity, MATCH_PAGE_SIZE, scanMatches } from '../core/editor/relatedIndex';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { hasEditorFilters, editorQueryKey } from '../core/editor/filters';
import type { EditorAdapter } from '../core/editor/adapters/types';
import type { EditorRequest, EditorResponse, EditorBlock, ExplorerLine } from '../core/editor/types';

let file: File | undefined;
let index: LineIndex | undefined;
let problem: string | null;
let peakRange: Extract<EditorRequest, { type: 'open' }>['peakRange'];
let route: Extract<EditorRequest, { type: 'open' }>['route'];
let backend: Extract<EditorRequest, { type: 'open' }>['backend'];
let adapter: EditorAdapter | undefined;
let base: number[] = [];
let cached: { key: string; matches: number[]; density: number[] } | undefined;
const send = (message: EditorResponse) => self.postMessage(message);
const mark = (row: EditorLine): ExplorerLine => ({ ...row, related: containsLine(base, row.number) });
function reporter(stage: 'index' | 'matches' | 'search', size: number) {
  let last = -Infinity;
  return (bytes: number) => {
    const now = performance.now();
    if (now - last >= 50 || bytes === size) { last = now; send({ type: 'progress', stage, bytes }); }
  };
}

self.onmessage = async (event: MessageEvent<EditorRequest>) => {
  const request = event.data;
  try {
    if (request.type === 'open') {
      if (file) throw new Error('Editor session already open');
      adapter = getEditorAdapter(request.formatId);
      file = request.file;
      problem = request.problem;
      route = request.route;
      peakRange = request.peakRange;
      backend = request.backend;
      index = await buildLineIndex(file, reporter('index', file.size));
      base = problem === null && !route && !backend && !peakRange ? [] : await scanMatches(file, { problem, route, backend, peakRange, text: '', filters: {} }, adapter, reporter('matches', file.size));
      send({ type: 'ready', lineCount: index.lineCount, matchCount: base.length, density: matchDensity(base, index.lineCount, Math.max(1, Math.min(80, index.lineCount))) });
      return;
    }
    if (!file || !index || !adapter) throw new Error('Editor index not ready');
    if (request.type === 'context') {
      const lines = await readLinePage(file, index, request.first, request.count);
      send({ type: 'context', id: request.id, lines: lines.map(mark) });
      return;
    }
    const { query } = request;
    const activeFilters = hasEditorFilters(query.filters);
    const filtered = query.mode === 'related' || !!query.text.trim() || activeFilters || !!query.backendEndpoint;
    let matches: number[] | undefined;
    let queryDensity: number[] | null = null;
    if (filtered) {
      if (query.mode === 'related' && !query.text.trim() && !activeFilters && !query.backendEndpoint) matches = base;
      else {
        const key = editorQueryKey(query);
        if (cached?.key !== key) {
          const found = await scanMatches(file, { problem: query.mode === 'related' ? problem : null, route: query.mode === 'related' ? route : undefined, peakRange: query.mode === 'related' ? peakRange : undefined, backend: query.mode === 'related' ? backend : undefined, text: query.text, filters: query.filters, backendEndpoint: query.backendEndpoint }, adapter, reporter('search', file.size));
          cached = { key, matches: found, density: matchDensity(found, index.lineCount, Math.max(1, Math.min(80, index.lineCount))) };
        }
        matches = cached.matches;
        queryDensity = cached.density;
      }
    }
    const totalItems = matches?.length ?? index.lineCount;
    const pageSize = filtered ? MATCH_PAGE_SIZE : MAX_PAGE_LINES;
    const offset = Math.max(0, Math.min(request.offset, Math.max(0, totalItems - 1)));
    let blocks: EditorBlock[];
    if (matches) {
      const layout = buildMatchPage(matches, offset, index.lineCount);
      const numbers = layout.flatMap((block) => block.kind === 'line' ? [block.number] : []);
      const rows = await readSelectedLines(file, index, numbers);
      const byNumber = new Map(rows.map((row) => [row.number, mark(row)]));
      blocks = layout.map((block): EditorBlock => block.kind === 'gap' ? block : { kind: 'line', row: byNumber.get(block.number)! });
    } else {
      const rows = await readLinePage(file, index, offset + 1);
      blocks = rows.map((row) => ({ kind: 'line', row: mark(row) }));
    }
    send({ type: 'page', id: request.id, page: { blocks, offset, totalItems, pageSize, filtered, queryDensity } });
  } catch (error) {
    send({ type: 'error', id: request.type === 'open' ? undefined : request.id, message: error instanceof Error ? error.message : String(error) });
  }
};
