import { PHP_ERROR_FORMAT } from '../core/logs/parsers/phpError.parser';
import { TOMCAT_CATALINA_FORMAT } from '../core/logs/parsers/tomcatCatalina.parser';
import { parseJoomlaRow } from '../core/logs/parsers/joomla.parser';
import { JOOMLA_FORMAT } from '../core/logs/parsers/joomlaSyntax';
import { buildWindowsFirewallLayoutIndex } from '../core/editor/windowsFirewallLayoutIndex';
import { parseWindowsFirewallRow, WINDOWS_FIREWALL_FORMAT } from '../core/logs/parsers/windowsFirewall.parser';
import { buildZeekLayoutIndex } from '../core/editor/zeekLayoutIndex';
import { parseZeekConnRow, ZEEK_CONN_FORMAT } from '../core/logs/parsers/zeekConn.parser';
import { parseWindowsDhcpAuditRow, WINDOWS_DHCP_AUDIT_FORMAT } from '../core/logs/parsers/windowsDhcpAudit.parser';
import { buildWindowsDhcpFieldsIndex, buildIisFieldsIndex, buildJoomlaFieldsIndex } from '../core/editor/iisFieldsIndex';
import { parseIisW3cRow } from '../core/logs/parsers/iisW3c.parser';
import { IIS_W3C_FORMAT } from '../core/logs/parsers/iisW3cSyntax';
import { buildLineIndex, readLinePage, readSelectedLines, MAX_PAGE_LINES } from '../core/editor/lineIndex';
import type { LineIndex, EditorLine } from '../core/editor/lineIndex';
import { buildMatchPage, containsLine, matchDensity, MATCH_PAGE_SIZE, scanMatches } from '../core/editor/relatedIndex';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { PHP_FPM_SLOW_FORMAT } from '../core/logs/parsers/phpFpmSlowSyntax';
import { readLogTrace } from '../core/editor/laravelTrace';
import { readMysqlSlowQueryRecord } from '../core/editor/mysqlSlowQueryRecord';
import { MYSQL_SLOW_QUERY_FORMAT } from '../core/logs/parsers/mysqlSlowQuery.parser';
import { SPRING_BOOT_FORMAT } from '../core/logs/parsers/springBoot.parser';
import { LARAVEL_FORMAT } from '../core/logs/parsers/laravel.parser';
import { hasEditorFilters, editorQueryKey } from '../core/editor/filters';
import type { EditorAdapter } from '../core/editor/adapters/types';
import type { EditorRequest, EditorResponse, EditorBlock, ExplorerLine } from '../core/editor/types';

let traceController: AbortController | undefined;
let file: File | undefined;
let index: LineIndex | undefined;
let windowsFirewallLayouts: Awaited<ReturnType<typeof buildWindowsFirewallLayoutIndex>> | undefined;
let zeekLayouts: Awaited<ReturnType<typeof buildZeekLayoutIndex>> | undefined;
let iisFields: Awaited<ReturnType<typeof buildIisFieldsIndex>> | undefined;
let problem: string | null;
let peakRange: Extract<EditorRequest, { type: 'open' }>['peakRange'];
let route: Extract<EditorRequest, { type: 'open' }>['route'];
let backend: Extract<EditorRequest, { type: 'open' }>['backend'];
let laravelException: Extract<EditorRequest, { type: 'open' }>['laravelException'];
let adapter: EditorAdapter | undefined;
let base: number[] = [];
let cached: { key: string; matches: number[]; density: number[] } | undefined;
const send = (message: EditorResponse) => self.postMessage(message);
const mark = (row: EditorLine): ExplorerLine => {
  const item: ExplorerLine = { ...row, related: containsLine(base, row.number) };
  const fields = !row.truncated && iisFields?.(row.number);
  const layout = !row.truncated && zeekLayouts?.(row.number);
  const wfLayout = !row.truncated && windowsFirewallLayouts?.(row.number);
  const entry = wfLayout ? parseWindowsFirewallRow(row.text,row.number,wfLayout) : layout ? parseZeekConnRow(row.text,row.number,layout) : fields && (adapter?.format === WINDOWS_DHCP_AUDIT_FORMAT ? parseWindowsDhcpAuditRow(row.text,row.number,fields) : adapter?.format === JOOMLA_FORMAT ? parseJoomlaRow(row.text, row.number, fields) : parseIisW3cRow(row.text, row.number, fields));
  if (entry && adapter) item.inspection = adapter.inspect(entry);
  return item;
};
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
      laravelException = request.laravelException;
      index = await buildLineIndex(file, reporter('index', file.size));
      if (adapter.format === WINDOWS_FIREWALL_FORMAT) windowsFirewallLayouts = await buildWindowsFirewallLayoutIndex(file);
      if (adapter.format === ZEEK_CONN_FORMAT) zeekLayouts = await buildZeekLayoutIndex(file);
      if (adapter.format === IIS_W3C_FORMAT) iisFields = await buildIisFieldsIndex(file);
      if (adapter.format === WINDOWS_DHCP_AUDIT_FORMAT) iisFields = await buildWindowsDhcpFieldsIndex(file);
      if (adapter.format === JOOMLA_FORMAT) iisFields = await buildJoomlaFieldsIndex(file);
      base = problem === null && !route && !backend && !peakRange && !laravelException ? [] : await scanMatches(file, { problem, route, backend, peakRange, laravelException, text: '', filters: {} }, adapter, reporter('matches', file.size));
      send({ type: 'ready', lineCount: index.lineCount, matchCount: base.length, density: matchDensity(base, index.lineCount, Math.max(1, Math.min(80, index.lineCount))) });
      return;
    }
    if (!file || !index || !adapter) throw new Error('Editor index not ready');
    if (request.type === 'mysqlRecord') {
      if (adapter.format !== MYSQL_SLOW_QUERY_FORMAT) return;
      traceController?.abort();
      const controller = new AbortController();
      traceController = controller;
      try {
        const record = await readMysqlSlowQueryRecord(file, index, request.line, controller.signal);
        if (!controller.signal.aborted) send({ type: 'mysqlRecord', id: request.id, line: request.line, record });
      } catch {
        if (!controller.signal.aborted) send({ type: 'mysqlRecord', id: request.id, line: request.line, record: null, error: 'No se pudo leer la consulta.' });
      }
      return;
    }
    if (request.type === 'trace') {
      if (adapter.format !== LARAVEL_FORMAT && adapter.format !== SPRING_BOOT_FORMAT && adapter.format !== TOMCAT_CATALINA_FORMAT && adapter.format !== PHP_FPM_SLOW_FORMAT && adapter.format !== PHP_ERROR_FORMAT) return;
      traceController?.abort();
      const controller = new AbortController();
      traceController = controller;
      try {
        const trace = await readLogTrace(file, index, request.line, adapter.format, controller.signal);
        if (!controller.signal.aborted) send({ type: 'trace', id: request.id, line: request.line, trace });
      } catch {
        if (!controller.signal.aborted) send({ type: 'trace', id: request.id, line: request.line, trace: null, error: 'No se pudo leer la traza.' });
      }
      return;
    }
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
          const found = await scanMatches(file, { problem: query.mode === 'related' ? problem : null, route: query.mode === 'related' ? route : undefined, peakRange: query.mode === 'related' ? peakRange : undefined, backend: query.mode === 'related' ? backend : undefined, laravelException: query.mode === 'related' ? laravelException : undefined, text: query.text, filters: query.filters, backendEndpoint: query.backendEndpoint }, adapter, reporter('search', file.size));
          cached = { key, matches: found, density: matchDensity(found, index.lineCount, Math.max(1, Math.min(80, index.lineCount))) };
        }
        matches = cached.matches;
        queryDensity = cached.density;
      }
    }
    const totalItems = matches?.length ?? index.lineCount;
    const pageSize = filtered ? MATCH_PAGE_SIZE : MAX_PAGE_LINES;
    const focus = request.focusLine === undefined ? -1 : matches ? matches.indexOf(request.focusLine) : request.focusLine - 1;
    const requestedOffset = focus >= 0 ? Math.floor(focus / pageSize) * pageSize : request.offset;
    const offset = Math.max(0, Math.min(requestedOffset, Math.max(0, totalItems - 1)));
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
