import { AnonymizedExport } from '../export/AnonymizedExport';
import { ExportMenu } from '../export/ExportMenu';
import type { ExportSource } from '../../core/export/anonymize';
import { CLOUDTRAIL_FORMAT } from '../../core/logs/parsers/cloudTrailSyntax';
import { LINUX_AUDITD_FORMAT } from '../../core/logs/parsers/linuxAuditd.parser';
import { PHP_ERROR_FORMAT } from '../../core/logs/parsers/phpError.parser';
import { HAPROXY_HTTP_FORMAT } from '../../core/logs/parsers/haproxyHttp.parser';
import { TOMCAT_CATALINA_FORMAT } from '../../core/logs/parsers/tomcatCatalina.parser';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AmbientBackground } from '../../components/ui/AmbientBackground';
import type { EditorRequest, EditorResponse, EditorPage, EditorQuery, ExplorerLine, EditorProblemSummary } from '../../core/editor/types';
import type { NginxBackendFilter } from '../../core/logs/analysis/nginxBackends';
import type { NginxRouteSummary } from '../../core/logs/analysis/nginxRoutes';
import type { LaravelExceptionScope } from '../../core/editor/types';
import { laravelExceptionLabel } from '../../core/logs/parsers/laravelException';
import type { LaravelTrace } from '../../core/editor/laravelTrace';
import { HTTP_ACCESS_FORMAT } from '../../core/logs/parsers/httpAccess.parser';
import { CADDY_ACCESS_FORMAT } from '../../core/logs/parsers/caddyAccessSyntax';
import { TRAEFIK_ACCESS_FORMAT } from '../../core/logs/parsers/traefikAccessSyntax';
import { CLOUDFLARE_HTTP_FORMAT } from '../../core/logs/parsers/cloudflareHttp.parser';
import { DOCKER_COMPOSE_FORMAT } from '../../core/logs/parsers/dockerCompose.parser';
import { SPRING_BOOT_FORMAT } from '../../core/logs/parsers/springBoot.parser';
import { NEXTCLOUD_FORMAT } from '../../core/logs/parsers/nextcloudSyntax';
import { ASPNET_CORE_JSON_FORMAT } from '../../core/logs/parsers/aspnetCoreJson.parser';
import { SYSTEMD_JOURNAL_FORMAT } from '../../core/logs/parsers/systemdJournalJson.parser';
import { MYSQL_ERROR_FORMAT } from '../../core/logs/parsers/mysqlError.parser';
import { PHP_FPM_SLOW_FORMAT } from '../../core/logs/parsers/phpFpmSlowSyntax';
import { MYSQL_SLOW_QUERY_FORMAT } from '../../core/logs/parsers/mysqlSlowQuery.parser';
import type { LogEntry } from '../../core/logs/parsers/types';
import { POSTGRESQL_JSON_FORMAT } from '../../core/logs/parsers/postgresqlJson.parser';
import { MODSECURITY_FORMAT } from '../../core/logs/parsers/modsecurity.parser';
import { SURICATA_EVE_FORMAT } from '../../core/logs/parsers/suricataEve.parser';
import { RABBITMQ_JSON_FORMAT } from '../../core/logs/parsers/rabbitmqJson.parser';
import { REDIS_SERVER_FORMAT } from '../../core/logs/parsers/redisServer.parser';
import { LARAVEL_FORMAT } from '../../core/logs/parsers/laravel.parser';
import type { EditorFilterDefinition, EditorFilterValues } from '../../core/editor/adapters/types';
import { findEditorAdapter } from '../../core/editor/adapters/registry';
import { hasEditorFilters, updateEditorFilter } from '../../core/editor/filters';
import { formatFileSize } from '../../core/utils/formatFileSize';
import { MAX_PAGE_LINES } from '../../core/editor/lineIndex';
import { adjacentOffset, combineWindow, extendWindow, remainingContext, retainWindowContext } from '../../core/editor/scrollWindow';
import type { WindowDirection } from '../../core/editor/scrollWindow';
import { clampItem, itemPageOffset, windowItemOrdinals } from '../../core/editor/globalScroll';
import { LogSyntax } from './components/LogSyntax';
import { EditorInspector } from './components/EditorInspector';
import { EditorLoading } from './components/EditorLoading';
import type { EditorProgressStage } from './components/EditorLoading';
import { EditorMinimap } from './components/EditorMinimap';
import { EditorGlobalScrollbar } from './components/EditorGlobalScrollbar';
import type { VisibleLines } from './components/EditorMinimap';
import './LogExplorer.css';

import { formatTableTimeRange, type TableTimeRange } from '../../core/logs/processing/tableTimeRange';

interface Props { file: File; formatId: string; format: string; problem: EditorProblemSummary | null; laravelException?: LaravelExceptionScope; peakRange?: TableTimeRange; route?: NginxRouteSummary; backend?: NginxBackendFilter & { count: number }; initialLine?: number; initialContainer?: string; initialFilters?: EditorFilterValues; filterChoices?: Readonly<Record<string, EditorFilterDefinition['options']>>; filterOptions?: Readonly<Record<string, ReadonlySet<string>>>; containerSuggestions?: readonly string[]; totalRecords: number; onBack: () => void; backLabel?: string }
const nf = new Intl.NumberFormat('es-ES');
const initialQuery: EditorQuery = { mode: 'related', text: '', filters: {} };
const allLinesQuery: EditorQuery = { mode: 'all', text: '', filters: {} };
const CONTEXT_STEP = 80;
const PREFETCH_DISTANCE = 160;
type ScrollAction = { kind: 'anchor'; key: string; top: number } | { kind: 'reset'; line?: number; end?: boolean; keepHorizontal?: boolean };
type NavigationSelection = { line?: number; end?: boolean; item?: number; preserveSelection?: boolean };

function captureAnchor(element: HTMLDivElement | null): ScrollAction | null {
  if (!element) return null;
  const top = element.getBoundingClientRect().top;
  const anchor = Array.from(element.querySelectorAll<HTMLElement>('[data-editor-anchor]'))
    .find((row) => row.getBoundingClientRect().bottom > top);
  return anchor ? { kind: 'anchor', key: anchor.dataset.editorAnchor!, top: anchor.getBoundingClientRect().top - top } : null;
}
const emptyPage: EditorPage = { blocks: [], offset: 0, totalItems: 0, pageSize: 40, filtered: true, queryDensity: null };

function CopyIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>; }

function InspectorIcon({ open }: { open: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M16 5h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3z" fill="currentColor" fillOpacity={open ? .35 : .18} stroke="none" />
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M15.5 5v14" />
  </svg>;
}

export function LogExplorer({ file, formatId, format, problem, laravelException, peakRange, route, backend, initialLine, initialContainer, initialFilters, filterChoices, filterOptions, containerSuggestions, totalRecords, onBack, backLabel = 'Volver al dashboard' }: Props) {
  const isJoomla = formatId === 'joomla';
  const isLinuxAuditd = formatId === LINUX_AUDITD_FORMAT;
  const isCloudTrail = formatId === CLOUDTRAIL_FORMAT;
  const isRabbitmq = formatId === RABBITMQ_JSON_FORMAT;
  const isModsecurity = formatId === MODSECURITY_FORMAT;
  const isSuricata = formatId === SURICATA_EVE_FORMAT;
  const isRedis = formatId === REDIS_SERVER_FORMAT;
  const isHaproxy = formatId === HAPROXY_HTTP_FORMAT;
  const isMongo = formatId === 'mongodb-json';
  const isElasticsearch = formatId === 'elasticsearch-server-json';
  const isPostfix = formatId === 'postfix-mail';
  const isSquid = formatId === 'squid-access';
  const isOpenSsh = formatId === 'openssh';
  const isUfw = formatId === 'ufw';
  const isDhcp = formatId === 'windows-dhcp-audit';
  const isPfsense = formatId === 'pfsense-filterlog';
  const isSyslog = formatId === 'syslog';
  const isNextcloud = formatId === NEXTCLOUD_FORMAT;
  const related = Boolean(problem || route || backend || peakRange || laravelException);
  const composeContainer = formatId === DOCKER_COMPOSE_FORMAT ? initialContainer : undefined;
  const openingQuery = useMemo<EditorQuery>(() => {
    if (related && initialLine === undefined) return initialQuery;
    if (initialFilters) return { ...allLinesQuery, filters: initialFilters };
    return composeContainer ? { ...allLinesQuery, filters: { container: composeContainer } } : allLinesQuery;
  }, [related, initialLine, composeContainer, initialFilters]);
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const inspectorToggle = useRef<HTMLButtonElement>(null);
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const traceId = useRef(0);
  const mysqlRecordId = useRef(0);
  const [mysqlRecordResult, setMysqlRecordResult] = useState<{ file: File; line: number; record: LogEntry | null; error?: string } | null>(null);
  const [traceResult, setTraceResult] = useState<{ file: File; line: number; trace: LaravelTrace | null; error?: string } | null>(null);
  const [exceptionText, setExceptionText] = useState(initialFilters?.exceptionClass ?? '');
  const [loggerText, setLoggerText] = useState(initialFilters?.logger ?? '');
  const [textFilterDrafts, setTextFilterDrafts] = useState<EditorFilterValues>(initialFilters ?? {});
  const [rayText, setRayText] = useState('');
  const [containerText, setContainerText] = useState(composeContainer ?? '');
  const [savedLaravel, setSavedLaravel] = useState<{ query: EditorQuery; line?: number } | null>(null);
  const pendingGap = useRef<string | null>(null);
  const windowPages = useRef<EditorPage[]>([]);
  const pendingWindow = useRef<WindowDirection | null>(null);
  const pendingNavigation = useRef(true);
  const scrollAction = useRef<ScrollAction | null>(null);
  const nextSelection = useRef<NavigationSelection>({});
  const lastScroll = useRef(0);
  const [streaming, setStreaming] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [matchCount, setMatchCount] = useState<number | null>(null);
  const [density, setDensity] = useState<number[]>([]);
  const [progress, setProgress] = useState<{ stage: EditorProgressStage; percent: number }>({ stage: 'index', percent: 0 });
  const [page, setPage] = useState<EditorPage>(emptyPage);
  const [query, setQuery] = useState<EditorQuery>(openingQuery);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [target, setTarget] = useState('');
  const [wrap, setWrap] = useState(true);
  const [selected, setSelected] = useState<ExplorerLine | null>(null);
  const [notice, setNotice] = useState('');
  const [inspector, setInspector] = useState(true);
  const [visible, setVisible] = useState<VisibleLines | null>(null);
  const [visibleItem, setVisibleItem] = useState(0);
  const [gaps, setGaps] = useState<Record<string, ExplorerLine[]>>({});
  const adapter = findEditorAdapter(formatId);
  const isLaravel = formatId === LARAVEL_FORMAT;
  const isSqlServer = formatId === 'sql-server-error';
  const isPostgresql = formatId === POSTGRESQL_JSON_FORMAT;
  const isMysql = formatId === MYSQL_ERROR_FORMAT;
  const isPhpError = formatId === PHP_ERROR_FORMAT;
  const isPhpFpmSlow = formatId === PHP_FPM_SLOW_FORMAT;
  const isMysqlSlow = formatId === MYSQL_SLOW_QUERY_FORMAT;
  const mysqlLine = isMysqlSlow && inspector && selected?.text.trimStart().startsWith('# Time:') ? selected.number : undefined;
  const currentMysql = mysqlLine !== undefined && mysqlRecordResult?.line === mysqlLine && mysqlRecordResult.file === file ? mysqlRecordResult : null;
  const isAspnetCore = formatId === ASPNET_CORE_JSON_FORMAT;
  const isSystemdJournal = formatId === SYSTEMD_JOURNAL_FORMAT;
  const isTomcat = formatId === TOMCAT_CATALINA_FORMAT;
  const isJavaTrace = isTomcat || formatId === SPRING_BOOT_FORMAT;
  const isCompose = formatId === DOCKER_COMPOSE_FORMAT;
  const isHttpAccess = formatId === HTTP_ACCESS_FORMAT;
  const isCaddy = formatId === CADDY_ACCESS_FORMAT;
  const isTraefik = formatId === TRAEFIK_ACCESS_FORMAT;
  const isCloudflare = formatId === CLOUDFLARE_HTTP_FORMAT;
  const isLaravelFiltered = isLaravel && !laravelException && (!!query.text || hasEditorFilters(query.filters));
  const traceLine = (isLaravel || isJavaTrace || isPhpFpmSlow || isPhpError) && inspector && selected && !selected.truncated && adapter?.parser.parseLine(selected.text, selected.number)
    ? selected.number : undefined;
  const currentTrace = traceLine !== undefined && traceResult?.line === traceLine && traceResult.file === file ? traceResult : null;
  const problemName = route ? route.method + ' ' + route.path : adapter?.problems.find((item) => item.id === problem?.id)?.label ?? problem?.id;
  const name = laravelException ? laravelException.exceptionClass + ' · ' + laravelExceptionLabel(laravelException) : backend ? `${backend.backend} · ${backend.level.toUpperCase()}` : peakRange ? `${problemName ?? (peakRange.kind === 'http-5xx-peak' ? 'Pico HTTP 5xx (UTC)' : 'Pico de errores')} · ${formatTableTimeRange(peakRange)}` : problemName;
  const activeEndpoint = query.backendEndpoint;
  const count = matchCount ?? backend?.count ?? route?.count ?? problem?.count ?? 0;
  const percentage = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 }).format(totalRecords ? count / totalRecords : 0);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    let instance: Worker | undefined;
    pendingNavigation.current = true;
    const fail = (message: string) => {
      if (pendingWindow.current) {
        pendingWindow.current = null;
        setStreaming(false);
        setNotice(`No se pudo ampliar el tramo: ${message}`);
        return;
      }
      pendingNavigation.current = false;
      setError(message); setBusy(false);
      if (pendingGap.current === null) { windowPages.current = []; setPage(emptyPage); setSelected(null); setGaps({}); }
      pendingGap.current = null;
    };
    try {
      instance = new Worker(new URL('../../workers/logEditor.worker.ts', import.meta.url), { type: 'module' });
      worker.current = instance;
      instance.onmessage = (event: MessageEvent<EditorResponse>) => {
        const message = event.data;
        if (message.type === 'progress') {
          setProgress({ stage: message.stage, percent: file.size ? Math.floor(message.bytes / file.size * 100) : 100 });
        } else if (message.type === 'ready') {
          setTotal(message.lineCount); setMatchCount(message.matchCount); setDensity(message.density);
          setProgress({ stage: 'page', percent: 0 });
          const request: EditorRequest = { type: 'page', id: ++requestId.current, query: openingQuery, offset: initialLine === undefined ? 0 : Math.floor((initialLine - 1) / MAX_PAGE_LINES) * MAX_PAGE_LINES };
          nextSelection.current = { line: initialLine };
          instance?.postMessage(request);
        } else if (message.type === 'mysqlRecord') {
          if (message.id === mysqlRecordId.current) setMysqlRecordResult({ ...message, file });
        } else if (message.type === 'trace') {
          if (message.id === traceId.current) setTraceResult({ ...message, file });
        } else if (message.type === 'page' && message.id === requestId.current) {
          const direction = pendingWindow.current;
          if (direction) {
            try {
              const next = extendWindow(windowPages.current, message.page, direction);
              const combined = combineWindow(next);
              scrollAction.current = captureAnchor(viewport.current);
              windowPages.current = next;
              setPage(combined);
              setGaps((old) => retainWindowContext(combined, old));
              pendingWindow.current = null;
              setStreaming(false);
            } catch (cause) { fail(cause instanceof Error ? cause.message : String(cause)); }
          } else {
            pendingNavigation.current = false;
            windowPages.current = [message.page];
            setPage(combineWindow(windowPages.current)); setBusy(false); setGaps({});
            const { line, end, item, preserveSelection } = nextSelection.current;
            nextSelection.current = {};
            const blocks = message.page.blocks;
            const firstLine = item !== undefined
              ? blocks.filter((block) => block.kind === 'line')[item - message.page.offset]
              : line !== undefined
                ? blocks.find((block) => block.kind === 'line' && block.row.number === line)
                  ?? (formatId === LARAVEL_FORMAT ? blocks.find((block) => block.kind === 'line') : undefined)
                : end ? blocks.findLast((block) => block.kind === 'line') : blocks.find((block) => block.kind === 'line');
            if (!preserveSelection) setSelected(firstLine?.kind === 'line' ? firstLine.row : null);
            const anchorLine = item !== undefined && item !== 0 && !end && firstLine?.kind === 'line' ? firstLine.row.number : line;
            scrollAction.current = { kind: 'reset', line: anchorLine, end, keepHorizontal: preserveSelection };
            setVisibleItem(item ?? message.page.offset);
          }
        } else if (message.type === 'context' && message.id === requestId.current) {
          const key = pendingGap.current;
          pendingGap.current = null;
          if (key) setGaps((old) => ({ ...old, [key]: [...(old[key] ?? []), ...message.lines] }));
          setBusy(false);
        } else if (message.type === 'error' && (message.id === undefined || message.id === requestId.current)) fail(message.message);
      };
      instance.onerror = () => fail('No se pudo ejecutar el motor del editor.');
      instance.onmessageerror = () => fail('No se pudo leer la respuesta del motor.');
      const request: EditorRequest = { type: 'open', file, formatId, problem: problem?.id ?? null, laravelException, peakRange, backend, route: route && { method: route.method, path: route.path } };
      instance.postMessage(request);
    } catch (cause) { fail(cause instanceof Error ? cause.message : String(cause)); }
    return () => { instance?.terminate(); worker.current = null; };
  }, [file, formatId, problem?.id, laravelException, peakRange, route, backend, initialLine, openingQuery]);

  useEffect(() => {
    const id = ++traceId.current;
    if (traceLine !== undefined) worker.current?.postMessage({ type: 'trace', id, line: traceLine } satisfies EditorRequest);

  }, [traceLine, file]);

  useEffect(() => {
    const id = ++mysqlRecordId.current;
    if (mysqlLine !== undefined) worker.current?.postMessage({ type: 'mysqlRecord', id, line: mysqlLine } satisfies EditorRequest);
  }, [mysqlLine, file]);

  // Compensate for inserted/evicted blocks using actual DOM heights, including wrapped lines.
  useLayoutEffect(() => {
    const element = viewport.current;
    const action = scrollAction.current;
    if (!element || !action) return;
    scrollAction.current = null;
    if (action.kind === 'anchor') {
      const row = Array.from(element.querySelectorAll<HTMLElement>('[data-editor-anchor]'))
        .find((item) => item.dataset.editorAnchor === action.key);
      if (row) element.scrollTop += row.getBoundingClientRect().top - element.getBoundingClientRect().top - action.top;
    } else {
      element.scrollTo({ top: action.end ? element.scrollHeight : 0, left: action.keepHorizontal ? element.scrollLeft : 0 });
      if (action.line !== undefined) {
        const row = element.querySelector<HTMLElement>(`[data-editor-line="${action.line}"]`);
        if (row) element.scrollTop += row.getBoundingClientRect().top - element.getBoundingClientRect().top;
      }
    }
    lastScroll.current = element.scrollTop;
  }, [page, gaps]);

  // Measure only rows physically intersecting the current viewport, not the whole window.
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = element.getBoundingClientRect();
        let first = Infinity;
        let last = 0;
        for (const row of Array.from(element.querySelectorAll<HTMLElement>('[data-editor-line]'))) {
          const bounds = row.getBoundingClientRect();
          if (bounds.bottom <= rect.top || bounds.top >= rect.bottom) continue;
          const line = Number(row.dataset.editorLine);
          first = Math.min(first, line);
          last = Math.max(last, line);
        }
        const firstItem = Array.from(element.querySelectorAll<HTMLElement>('[data-editor-item]')).find((row) => {
          const bounds = row.getBoundingClientRect();
          return bounds.bottom > rect.top && bounds.top < rect.bottom;
        });
        if (firstItem) setVisibleItem(Number(firstItem.dataset.editorItem));
        else if (!busy) setVisibleItem(page.offset);
        // At the actual end of the last window the global thumb reaches the end.
        if (!busy && page.totalItems > 1 && page.offset + page.pageSize >= page.totalItems && element.scrollHeight > element.clientHeight + 2 && element.scrollHeight - element.clientHeight - element.scrollTop <= 2) {
          setVisibleItem(page.totalItems - 1);
        }
        setVisible((previous) => {
          const next = last > 0 ? { first, last } : null;
          return previous?.first === next?.first && previous?.last === next?.last ? previous : next;
        });
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => { observer.disconnect(); element.removeEventListener('scroll', measure); cancelAnimationFrame(frame); };
  }, [page, gaps, wrap, busy, inspector]);

  const navigate = (next: EditorQuery, offset = 0, selection: NavigationSelection = {}) => {
    if (!worker.current || total === null || busy || pendingNavigation.current || pendingWindow.current || pendingGap.current || scrollAction.current) return;
    pendingNavigation.current = true;
    nextSelection.current = selection;
    scrollAction.current = null;
    setQuery(next); setBusy(true); setError(''); setNotice('');
    setProgress({ stage: 'page', percent: 0 });
    const request: EditorRequest = { type: 'page', id: ++requestId.current, query: next, offset, ...(isLaravel && selection.line ? { focusLine: selection.line } : {}) };
    worker.current.postMessage(request);
  };
  const jump = (line: number) => {
    if (total === null || !Number.isSafeInteger(line) || line < 1 || line > total) { setNotice('Introduce un número de línea válido.'); return; }
    if (isLaravelFiltered) setSavedLaravel({ query, line: selected?.number });
    if (isLaravel || isJavaTrace) setExceptionText('');
    if (isJavaTrace) setLoggerText('');
    if (isCompose) setContainerText('');
    if (isCloudflare) setRayText('');
    if (isPostfix || isOpenSsh || isSquid || isUfw || isDhcp || isPfsense || isNextcloud || isJoomla || isLinuxAuditd || isCloudTrail || isHaproxy || isRabbitmq || isModsecurity || isSuricata || isElasticsearch || isMongo || isSqlServer || isPostgresql || isMysql || isAspnetCore || isSystemdJournal || isMysqlSlow || isPhpFpmSlow || isPhpError || isCaddy || isHttpAccess) setTextFilterDrafts({});
    setSearch(''); navigate({ mode: 'all', text: '', filters: {} }, Math.floor((line - 1) / MAX_PAGE_LINES) * MAX_PAGE_LINES, { line });
  };
  const navigateGlobal = (requested: number) => {
    const element = viewport.current;
    const size = windowPages.current[0]?.pageSize;
    if (!element || !size || !page.totalItems || busy || pendingNavigation.current || pendingWindow.current || pendingGap.current || scrollAction.current) return;
    const item = clampItem(requested, page.totalItems);
    const end = item === page.totalItems - 1;
    if (item >= page.offset && item < page.offset + page.pageSize) {
      const row = element.querySelector<HTMLElement>(`.ll-editor__row[data-editor-item="${item}"]`);
      if (item === 0 || end || row) {
        if (item === 0) element.scrollTop = 0;
        else if (end) element.scrollTop = element.scrollHeight;
        else if (row) element.scrollTop += row.getBoundingClientRect().top - element.getBoundingClientRect().top;
        return;
      }
    }
    navigate(query, itemPageOffset(item, page.totalItems, size), { item, end, preserveSelection: true });
  };
  const clearBackend = () => {
    if (selected && !query.text && !hasEditorFilters(query.filters)) jump(selected.number);
    else navigate({ mode: 'all', text: query.text, filters: query.filters });
    viewport.current?.focus({ preventScroll: true });
  };
  const goTo = (event: FormEvent) => { event.preventDefault(); jump(Number(target)); };
  const requestWindow = (direction: WindowDirection) => {
    if (!worker.current || total === null || busy || pendingNavigation.current || pendingWindow.current || pendingGap.current || scrollAction.current) return;
    const offset = adjacentOffset(windowPages.current, direction);
    if (offset === null) return;
    pendingWindow.current = direction;
    setStreaming(true); setNotice('');
    const request: EditorRequest = { type: 'page', id: ++requestId.current, query, offset };
    worker.current.postMessage(request);
  };
  const scrollGlobalStep = (direction: -1 | 1, fullPage: boolean) => {
    const element = viewport.current;
    if (!element || busy || streaming) return;
    const previous = element.scrollTop;
    element.scrollTop += direction * (fullPage ? Math.max(36, element.clientHeight - 36) : 36);
    if (element.scrollTop === previous) requestWindow(direction < 0 ? 'previous' : 'next');
  };
  const handleScroll = (element: HTMLDivElement) => {
    const top = element.scrollTop;
    const delta = top - lastScroll.current;
    lastScroll.current = top;
    if (delta > 0 && element.scrollHeight - element.clientHeight - top <= PREFETCH_DISTANCE) requestWindow('next');
    else if (delta < 0 && top <= PREFETCH_DISTANCE) requestWindow('previous');
  };
  const findAll = (text: string) => { setSearch(text); navigate({ mode: 'all', text, filters: {} }); };
  const toggleGap = (first: number, last: number, more = false) => {
    if (!worker.current || busy || pendingNavigation.current || pendingWindow.current || pendingGap.current || scrollAction.current) return;
    const key = `${first}-${last}`;
    if (gaps[key] && !more) { setGaps((old) => { const next = { ...old }; delete next[key]; return next; }); return; }
    const start = first + (gaps[key]?.length ?? 0);
    const available = remainingContext(gaps);
    if (start > last) return;
    if (!available) { setNotice('Límite de contexto del tramo. Cierra otro bloque o abre el archivo completo.'); return; }
    pendingGap.current = key; setBusy(true); setError(''); setProgress({ stage: 'context', percent: 0 });
    const request: EditorRequest = { type: 'context', id: ++requestId.current, first: start, count: Math.min(CONTEXT_STEP, last - start + 1, available) };
    worker.current.postMessage(request);
  };
  const copy = async (row: ExplorerLine) => {
    if (row.truncated) return;
    try { await navigator.clipboard.writeText(row.text); setNotice(`Línea ${nf.format(row.number)} copiada.`); }
    catch { setNotice('No se pudo acceder al portapapeles.'); }
  };
  const [anonymousSource, setAnonymousSource] = useState<ExportSource | null>(null);
  const exportAnonymized = () => {
    const rows = page.blocks.flatMap((block) => block.kind === 'line' ? [block.row] : (gaps[`${block.first}-${block.last}`] ?? []));
    if (!rows.length || rows.some(row => row.truncated)) { setNotice('No se puede anonimizar un tramo vacío o con líneas parciales.'); return; }
    setAnonymousSource({ kind: 'rows', format: formatId, rows: rows.map(row => ({ number: row.number, text: row.text })) });
  };
  const exportWindow = () => {
    const rows = page.blocks.flatMap((block) => block.kind === 'line' ? [block.row] : (gaps[`${block.first}-${block.last}`] ?? []));
    if (!rows.length || rows.some((row) => row.truncated)) { setNotice('No se puede exportar un tramo vacío o con líneas parciales.'); return; }
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.text).join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${file.name}.tramo.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Registros cargados exportados.');
  };
  const renderLine = (row: ExplorerLine, item?: number) => <div key={row.number} data-editor-item={item} data-editor-line={row.number} data-editor-anchor={`line-${row.number}`} className={`ll-editor__row${row.related ? ' ll-editor__row--match' : ''}${selected?.number === row.number ? ' ll-editor__row--selected' : ''}`}>
    <button className="ll-editor__gutter" type="button" aria-label={`Seleccionar línea ${row.number}`} aria-pressed={selected?.number === row.number} onClick={() => { setSelected(row); setInspector(true); }}>{row.number}</button>
    <code onClick={() => { setSelected(row); setInspector(true); }}><LogSyntax text={row.text || ' '} adapter={adapter} problem={row.related ? problem?.id : undefined} query={query.text}/>{row.truncated && <span className="ll-editor__truncated"> [vista parcial]</span>}</code>
    <button className="ll-editor__copy" type="button" disabled={row.truncated} title="Copiar registro" aria-label={`Copiar línea ${row.number}`} onClick={() => void copy(row)}><CopyIcon /></button>
  </div>;
  const loading = busy && !error && progress.stage !== 'context';
  const lastItem = Math.min(page.totalItems, page.offset + page.pageSize);
  const label = page.filtered ? (page.totalItems === 1 ? 'coincidencia' : 'coincidencias') : (page.totalItems === 1 ? 'línea' : 'líneas');
  const inspectorAction = inspector ? 'Ocultar inspector' : 'Mostrar inspector';
  const disabled = busy || streaming || total === null;
  const hasPrevious = page.offset > 0;
  const hasNext = lastItem < page.totalItems;
  const contextAvailable = remainingContext(gaps);
  const itemOrdinals = windowItemOrdinals(page);
  return <dialog className="ll-editor" ref={dialog} onCancel={(event) => { event.preventDefault(); onBack(); }} onKeyDown={(event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); searchInput.current?.focus(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'g') { event.preventDefault(); document.getElementById('ll-editor-line-target')?.focus(); }
  }} aria-label="LogLens Editor">
    <AmbientBackground />
    {anonymousSource && <AnonymizedExport source={anonymousSource} file={file} onClose={() => setAnonymousSource(null)} />}
    <div className="ll-editor__shell">
      <header className="ll-editor__header">
        <div className="ll-editor__identity">
          <img src="/LogLens_loglens-horizontal.svg" alt="LogLens" />
          <span className="ll-editor__title-pill">Explorador de registros</span>
        </div>
        <div className="ll-editor__header-actions">
          <span className="ll-editor__badge">SOLO LECTURA · LOCAL</span>
          <button type="button" className="ll-editor__back" onClick={onBack}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 6-6 6 6 6M6 12h14" />
            </svg>
            {backLabel}
          </button>
        </div>
      </header>
      <div className="ll-editor__file"><div className="ll-editor__filename"><div><h1>{file.name}</h1><p>{formatFileSize(file.size)} · {format} · {total === null ? 'Indexando…' : `${nf.format(total)} líneas`}</p></div></div>{(related || activeEndpoint) && <div className="ll-editor__summary"><div><small>{backend || activeEndpoint ? 'Backend seleccionado' : route ? 'Ruta seleccionada' : laravelException ? 'Excepción seleccionada' : peakRange && !problem ? 'Intervalo seleccionado' : 'Problema seleccionado'}</small><strong className="ll-editor__problem">{activeEndpoint ?? name}</strong></div><div><small>Coincidencias</small><strong className="ll-editor__count">{activeEndpoint ? (busy || error ? '…' : nf.format(page.totalItems)) : nf.format(count)}</strong></div>{!activeEndpoint && !route && !backend && !peakRange && !laravelException && <div><small>De registros válidos</small><strong>{percentage}</strong></div>}</div>}</div>
      <div className={`ll-editor__layout${inspector ? '' : ' ll-editor__layout--wide'}`}>
        <main className="ll-editor__workspace">
          <div className="ll-editor__view-bar">
            {isLaravel && (isLaravelFiltered || savedLaravel) && <div className="ll-editor__view-switch" role="group" aria-label="Vista de registros">
              <button type="button" aria-pressed={isLaravelFiltered} disabled={disabled || (!isLaravelFiltered && !savedLaravel)}
                onClick={() => {
                  if (!savedLaravel || isLaravelFiltered) return;
                  setSearch(savedLaravel.query.text);
                  setExceptionText(savedLaravel.query.filters.exceptionClass ?? '');
                  navigate(savedLaravel.query, 0, { line: savedLaravel.line });
                }}>Resultados</button>
              <button type="button" aria-pressed={!isLaravelFiltered} disabled={disabled}
                onClick={() => { if (isLaravelFiltered) jump(selected?.number ?? 1); }}>Archivo completo</button>
            </div>}
            {(isPhpFpmSlow || isPhpError) && (query.text || hasEditorFilters(query.filters)) && <div className="ll-editor__view-switch">
              <button type="button" disabled={disabled} onClick={() => jump(selected?.number ?? 1)}>Archivo completo</button>
            </div>}
            {related && <div className="ll-editor__view-switch" role="group" aria-label="Vista de registros">
              <button type="button" aria-pressed={query.mode === 'related'} disabled={disabled}
                onClick={() => { if (query.mode === 'all') { setSearch(''); navigate(initialQuery); } }}>
                Relacionados
              </button>
              <button type="button" aria-pressed={query.mode === 'all' && !activeEndpoint} disabled={disabled}
                onClick={() => {
                  if (query.mode === 'all' && !activeEndpoint) return;
                  if (selected) jump(selected.number);
                  else { setSearch(''); navigate(allLinesQuery); }
                }}>
                Archivo completo
              </button>
            </div>}
            <button type="button" className="ll-editor__inspector-toggle" ref={inspectorToggle}
              aria-label={inspectorAction} aria-expanded={inspector} aria-controls="ll-editor-side" title={inspectorAction}
              onClick={() => setInspector((open) => !open)}>
              <InspectorIcon open={inspector} />
            </button>
          </div>
          <div className="ll-editor__toolbar">
            <form className="ll-editor__search" onSubmit={(event) => { event.preventDefault(); navigate({ ...query, text: search }); }}><input ref={searchInput} type="search" aria-label="Buscar registros" placeholder={isPostfix ? 'Buscar Queue ID, proceso, host o mensaje.' : isOpenSsh ? 'Buscar usuario, IP, método o registro.' : isSquid ? 'Buscar URI, cliente, método o código.' : isUfw ? 'Buscar IP, interfaz, puerto o protocolo.' : isDhcp ? 'Buscar ID, IPv4, host, MAC o descripción.' : isPfsense ? 'Buscar IP, regla, puerto o protocolo.' : isCloudTrail ? 'Buscar servicio, operación, región, tipo o código.' : isLinuxAuditd ? 'Buscar ID, host, tipo o contenido original.' : isHaproxy ? 'Buscar cliente, frontend, backend, servidor o estado.' : isModsecurity ? 'Buscar ID de regla, IP o transacción.' : isSuricata ? 'Buscar firma, IP, protocolo o flow_id.' : isRabbitmq ? 'Buscar en mensaje, dominio, PID o módulo Erlang.' : formatId === 'kubernetes-cri' ? 'Buscar en fragmento físico, flujo, etiqueta o fecha.' : isElasticsearch ? 'Buscar en mensaje, clúster, nodo, logger o excepción.' : formatId === 'mongodb-json' ? 'Buscar en mensaje, componente, contexto o ID de evento.' : formatId === 'docker-json-file' ? 'Buscar en mensaje decodificado, flujo o fecha.' : formatId === 'sql-server-error' ? 'Buscar en mensaje, proceso, código o severidad.' : formatId === 'joomla' ? 'Buscar en mensaje, categoría, prioridad o IP.' : isSyslog ? 'Buscar en host, servicio, mensaje o datos estructurados.' : isNextcloud ? 'Buscar en mensaje, app, ID de petición o traza.' : formatId === 'iis-w3c' ? 'Buscar método, ruta o código IIS.' : formatId === 'apache-error' ? 'Buscar en mensaje, módulo, código AH o cliente.' : isPhpError ? 'Buscar en mensaje, archivo, excepción o traza PHP.' : isPhpFpmSlow ? 'Buscar en pool, script o traza.' : isMysqlSlow ? 'Buscar en SQL, usuario, base o hilo.' : isSystemdJournal ? 'Buscar en mensaje, servicio, host o arranque.' : isAspnetCore ? 'Buscar en mensaje, categoría, EventId o excepción.' : isMysql ? 'Buscar en mensaje, código, subsistema o hilo.' : isPostgresql ? 'Buscar en mensaje, SQL o detalle.' : isTomcat ? 'Buscar en mensaje, clase, método, hilo o traza.' : isJavaTrace ? 'Buscar en mensaje, logger, hilo o traza.'  : isCaddy ? 'Buscar por dominio, método o ruta.' : isTraefik ? 'Buscar en ruta, router o servicio.' : isCompose || isCloudflare ? 'Buscar en la línea original.' : isLaravel ? 'Buscar en el mensaje…' : 'Buscar IP, mensaje, ruta…'} value={search} disabled={disabled} onChange={(event) => setSearch(event.target.value)} /><button type="submit" disabled={disabled}>Buscar</button></form>
            {adapter?.filters.filter((filter) => !filter.acceptsText).map((filter) => (
              <select
                key={filter.id}
                aria-label={`Filtrar ${filter.label.toLowerCase()}`}
                disabled={disabled}
                value={query.filters[filter.id] ?? ''}
                onChange={(event) => navigate({ ...query, filters: updateEditorFilter(query.filters, filter.id, event.target.value) })}
              >
                <option value="">{filter.allLabel}</option>
                {(filterChoices?.[filter.id] ?? filter.options).filter((option) => !filterOptions?.[filter.id] || filterOptions[filter.id].has(option.value)).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            ))}
            {(isLaravel || isJavaTrace) && <form className="ll-editor__search" onSubmit={(event) => {
              event.preventDefault();
              const value = exceptionText.trim();
              const definition = adapter?.filters.find((filter) => filter.id === 'exceptionClass');
              if (value && !definition?.acceptsText?.(value)) {
                setNotice('Introduce el nombre exacto de la excepción, incluido su namespace si lo tiene.');
                return;
              }
              navigate({ ...query, filters: updateEditorFilter(query.filters, 'exceptionClass', value) });
            }}><input type="text" aria-label="Clase de excepción exacta" placeholder="Clase de excepción exacta" value={exceptionText}
              disabled={disabled} onChange={(event) => setExceptionText(event.target.value)} />
              <button type="submit" disabled={disabled}>Aplicar</button>
            </form>}
            {isJavaTrace && <form className="ll-editor__search" onSubmit={(event) => {
              event.preventDefault();
              const value = loggerText.trim();
              const definition = adapter?.filters.find((filter) => filter.id === 'logger');
              if (value && !definition?.acceptsText?.(value)) {
                setNotice(isTomcat ? 'Introduce la clase de origen exacta.' : 'Introduce el nombre exacto del logger tal como aparece en el registro.');
                return;
              }
              setNotice('');
              setLoggerText(value);
              navigate({ ...query, filters: updateEditorFilter(query.filters, 'logger', value) });
            }}><input type="text" aria-label={isTomcat ? "Clase de origen exacta" : "Logger exacto"} placeholder={isTomcat ? "Clase de origen exacta" : "Logger exacto"} value={loggerText}
              spellCheck={false} autoComplete="off" disabled={disabled} onChange={(event) => setLoggerText(event.target.value)} />
              <button type="submit" disabled={disabled}>{isTomcat ? "Filtrar clase" : "Filtrar logger"}</button>
            </form>}
            {(isPostfix || isOpenSsh || isSquid || isUfw || isDhcp || isPfsense || isJoomla || isLinuxAuditd || isCloudTrail || isHaproxy || isRabbitmq || isModsecurity || isSuricata || isRedis || isElasticsearch || isMongo || isSyslog || isNextcloud || isSqlServer || isPostgresql || isMysql || isAspnetCore || isSystemdJournal || isMysqlSlow || isPhpFpmSlow || isPhpError || isTraefik || isCaddy || isHttpAccess) && adapter?.filters.filter((filter) => filter.acceptsText).map((filter) =>
              <form className="ll-editor__search" key={filter.id} onSubmit={(event) => {
                event.preventDefault();
                const draft = textFilterDrafts[filter.id] ?? '';
                const value = isSuricata && (filter.id === 'eveSignature' || filter.id === 'eveCategory') ? draft : filter.id === 'sqlState' || filter.id === 'errorCode'
                  ? draft.trim().toUpperCase() : filter.id === 'subsystem' || filter.id === 'eventId' || isSystemdJournal || isMysqlSlow || isTraefik || isCaddy || isHttpAccess || isNextcloud || isSyslog || isRedis || isRabbitmq || isModsecurity || isSuricata || isHaproxy || isLinuxAuditd || isCloudTrail || isPfsense || isPostfix || isOpenSsh || isSquid || isUfw || isSqlServer ? draft.trim() : draft;
                if (value && !filter.acceptsText?.(value)) {
                  setNotice(isPostfix ? 'Introduce el valor exacto del campo Postfix.' : isOpenSsh ? 'Introduce el valor exacto del campo SSH, sin espacios.' : isSquid ? 'Introduce el valor exacto del campo Squid, sin espacios.' : isUfw ? 'Introduce el valor exacto del campo UFW, sin espacios.' : isDhcp ? 'Introduce el valor exacto del campo DHCP.' : isPfsense ? 'Introduce el valor exacto del campo pfSense, sin espacios.' : isJoomla ? 'Introduce la categoría exacta del registro Joomla.' : isCloudTrail ? 'Introduce el valor exacto del campo CloudTrail.' : isLinuxAuditd ? 'Introduce el host, tipo o clave exacta del evento Auditd.' : isHaproxy ? 'Introduce el valor exacto del registro HAProxy (estado 503, familia 5xx o nombre sin espacios).' : isModsecurity ? 'Introduce el valor exacto del campo ModSecurity.' : isSuricata ? 'Introduce el valor exacto del campo EVE, sin saltos de línea; flow_id es un entero uint64.' : isRabbitmq ? 'Introduce el dominio o PID Erlang exacto, sin saltos de línea.' : isRedis ? 'Introduce el PID numérico exacto del proceso Redis.' : isElasticsearch ? 'Introduce el valor exacto del campo Elasticsearch, sin saltos de línea.' : isSqlServer ? 'Introduce el proceso, código o estado exacto de SQL Server.' : isMongo ? 'Introduce el valor exacto del campo MongoDB, sin saltos de línea.' : isSyslog ? 'Introduce el host o servicio exacto, sin espacios.' : isNextcloud ? 'Introduce el nombre exacto de la app o el ID exacto de la petición.' : isCaddy ? 'Introduce un dominio exacto, sin URL ni espacios.' : isHttpAccess ? 'Introduce una ruta exacta que empiece por /, sin parámetros.' : isTraefik ? 'Introduce el nombre exacto de router o servicio.' : isPhpFpmSlow ? 'Introduce el valor exacto del registro, sin saltos de línea.' : isPhpError ? 'Introduce el archivo o la clase exactos, sin saltos de línea.' : filter.id === 'bootId' ? 'Introduce el ID de arranque de 32 caracteres hexadecimales.'
                    : filter.id === 'minQueryMs' ? 'Introduce la duración mínima en milisegundos, con punto decimal si hace falta.' : filter.id === 'threadId' ? 'Introduce el identificador numérico del hilo.' : isSystemdJournal ? 'Introduce el nombre exacto de servicio o host.'
                    : filter.id === 'errorCode' ? 'Introduce un código MySQL completo, por ejemplo MY-010119.'
                    : filter.id === 'subsystem' ? 'Introduce un subsistema de MySQL, por ejemplo InnoDB.'
                    : filter.id === 'sqlState' ? 'Introduce un SQLSTATE de 5 caracteres, por ejemplo 23505.' : filter.id === 'eventId' ? 'Introduce un EventId entero, sin decimales.' : filter.id === 'category' ? 'Introduce el nombre exacto de la categoría.' : 'Introduce el nombre exacto de la base de datos.');
                  return;
                }
                setNotice('');
                setTextFilterDrafts((old) => ({ ...old, [filter.id]: value }));
                navigate({ ...query, filters: updateEditorFilter(query.filters, filter.id, value) });
              }}>
                <input type="text" aria-label={filter.label + ' exacto'} placeholder={filter.label}
                  value={textFilterDrafts[filter.id] ?? ''} spellCheck={false} autoComplete="off" disabled={disabled}
                  onChange={(event) => { const value = event.target.value; setTextFilterDrafts((old) => ({ ...old, [filter.id]: value })); }} />
                <button type="submit" disabled={disabled}>Filtrar</button>
              </form>
            )}
            {isCloudflare && <form className="ll-editor__search" onSubmit={(event) => {
              event.preventDefault();
              const value = rayText.trim();
              const definition = adapter?.filters.find((filter) => filter.id === 'rayId');
              if (value && !definition?.acceptsText?.(value)) {
                setNotice('El Ray ID debe tener 16 caracteres hexadecimales.');
                return;
              }
              setNotice('');
              setRayText(value);
              navigate({ ...query, filters: updateEditorFilter(query.filters, 'rayId', value) });
            }}><input type="text" aria-label="Ray ID exacto" placeholder="Ray ID exacto" value={rayText}
              spellCheck={false} autoComplete="off" disabled={disabled} onChange={(event) => setRayText(event.target.value)} />
              <button type="submit" disabled={disabled}>Filtrar Ray ID</button>
            </form>}
            {isCompose && <form className="ll-editor__search" onSubmit={(event) => {
              event.preventDefault();
              const value = containerText.trim();
              const definition = adapter?.filters.find((filter) => filter.id === 'container');
              if (value && !definition?.acceptsText?.(value)) {
                setNotice('Introduce el nombre exacto de un contenedor, por ejemplo web-1.');
                return;
              }
              setContainerText(value);
              navigate({ ...query, filters: updateEditorFilter(query.filters, 'container', value) });
            }}><input type="text" list="ll-editor-compose-containers" autoComplete="off"
              aria-label="Nombre exacto del contenedor" placeholder="Contenedor exacto" value={containerText}
              disabled={disabled} onChange={(event) => setContainerText(event.target.value)} />
              <datalist id="ll-editor-compose-containers">
                {containerSuggestions?.map((name) => <option key={name} value={name} />)}
              </datalist>
              <button type="submit" disabled={disabled}>Filtrar</button>
            </form>}
            {(query.text || hasEditorFilters(query.filters)) && <button type="button" disabled={disabled} onClick={() => { setSearch(''); setExceptionText(''); setLoggerText(''); setContainerText(''); setRayText(''); setTextFilterDrafts({}); setSavedLaravel(null); navigate({ ...query, text: '', filters: {} }); }}>Limpiar</button>}
            <form className="ll-editor__jump" onSubmit={goTo}><label htmlFor="ll-editor-line-target">Ir a línea</label><input id="ll-editor-line-target" inputMode="numeric" value={target} disabled={disabled} onChange={(event) => setTarget(event.target.value)} placeholder="N.º"/><button type="submit" disabled={disabled}>Ir</button></form>
            <button type="button" aria-pressed={wrap} onClick={() => setWrap((value) => !value)}>Ajuste {wrap ? 'ON' : 'OFF'}</button><ExportMenu disabled={disabled || !page.totalItems} originalLabel="Exportar original" original={exportWindow} anonymized={exportAnonymized} />
          </div>
          <div className="ll-editor__scope"><span>{activeEndpoint ? 'Filtrado por backend' : isCompose && query.filters.container ? ('Contenedor: ' + query.filters.container) : query.mode === 'related' ? name : 'Archivo original'}{query.text ? ` · búsqueda: ${query.text}` : ''}</span><span>{busy ? (total === null ? `${progress.stage === 'matches' ? 'Localizando coincidencias' : 'Indexando archivo'}… ${progress.percent}%` : progress.stage === 'search' ? `Buscando… ${progress.percent}%` : progress.stage === 'context' ? 'Cargando contexto…' : 'Cargando registros…') : streaming ? 'Cargando registros…' : `${nf.format(page.totalItems)} ${label}`}</span></div>
          {activeEndpoint && <div className="ll-editor__backend-scope">
            <span>Backend: <strong>{activeEndpoint}</strong></span>
            <button type="button" disabled={disabled} aria-label="Quitar filtro de backend" title="Quitar filtro de backend" onClick={clearBackend}>×</button>
          </div>}
          <div className={`ll-editor__scroll-area${page.totalItems > 1 ? ' ll-editor__scroll-area--global' : ''}`}>
          <div id="ll-editor-viewport" className={`ll-editor__viewport${wrap ? ' ll-editor__viewport--wrap' : ''}`} ref={viewport} tabIndex={0} aria-label="Registros originales" aria-busy={busy || streaming}
            onScroll={(event) => handleScroll(event.currentTarget)}
            onWheel={(event) => {
              if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
              const element = event.currentTarget;
              if (event.deltaY < 0 && element.scrollTop <= 2) requestWindow('previous');
              if (event.deltaY > 0 && element.scrollHeight - element.clientHeight - element.scrollTop <= 2) requestWindow('next');
            }}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if ((event.ctrlKey || event.metaKey) && (event.key === 'Home' || event.key === 'End')) {
                event.preventDefault();
                const end = event.key === 'End';
                const size = windowPages.current[0]?.pageSize;
                if (size) navigate(query, end ? Math.floor(Math.max(0, page.totalItems - 1) / size) * size : 0, { end });
              }
            }}>
            {error && <div role="alert" className="ll-editor__message">{error}</div>}
            {loading && <EditorLoading stage={progress.stage} percent={progress.percent} fileName={file.name} fileSize={formatFileSize(file.size)} />}
            {!busy && total !== null && !page.totalItems && !error && <div className="ll-editor__message">No se encontraron registros para esta consulta.</div>}
            {!loading && hasPrevious && <button className="ll-editor__stream-edge" type="button" disabled={disabled} onClick={() => requestWindow('previous')}>{streaming ? 'Cargando registros…' : '↑ Desplázate para cargar registros anteriores'}</button>}
            {!loading && page.blocks.map((block, index) => {
              const item = itemOrdinals[index];
              if (block.kind === 'line') return renderLine(block.row, item);
              const key = `${block.first}-${block.last}`; const opened = gaps[key]; const length = block.last - block.first + 1;
              return <div key={key} className="ll-editor__fold" data-editor-item={item}><button type="button" className="ll-editor__fold-button" data-editor-anchor={`gap-${key}`} disabled={disabled} aria-expanded={!!opened} onClick={() => toggleGap(block.first, block.last)}><span aria-hidden="true">{opened ? '⌄' : '›'}</span><span>{opened ? 'Ocultar' : 'Mostrar'} líneas {nf.format(block.first)}–{nf.format(block.last)} <small>({nf.format(length)} {length === 1 ? 'línea' : 'líneas'})</small></span></button>{opened?.map((row) => renderLine(row))}{opened && opened.length < length && <button className="ll-editor__more" type="button" disabled={disabled} onClick={() => contextAvailable ? toggleGap(block.first, block.last, true) : jump(block.first + opened.length)}>{contextAvailable ? `Mostrar ${nf.format(Math.min(CONTEXT_STEP, length - opened.length, contextAvailable))} más · ${nf.format(length - opened.length)} pendientes` : 'Continuar contexto en archivo completo'}</button>}</div>;
            })}
            {!loading && hasNext && <button className="ll-editor__stream-edge" type="button" disabled={disabled} onClick={() => requestWindow('next')}>{streaming ? 'Cargando registros…' : '↓ Desplázate para cargar más registros'}</button>}
          </div>
            {page.totalItems > 1 && <EditorGlobalScrollbar total={page.totalItems} item={visibleItem} filtered={page.filtered} disabled={disabled || !!error} onScrollStep={scrollGlobalStep} onNavigate={navigateGlobal} />}
          </div>
          <div className="ll-editor__pager ll-editor__window-status">
            <span>
              {loading
                ? 'Preparando registros…'
                : visible
                  ? `Líneas ${nf.format(visible.first)}–${nf.format(visible.last)}`
                  : ''}
            </span>
            {streaming && (
              <span className="ll-editor__stream-label" role="status">
                Cargando registros…
              </span>
            )}
          </div>
        </main>
        <div id="ll-editor-side" className="ll-editor__side" hidden={!inspector}>{inspector && <><EditorInspector adapter={adapter} row={selected} problem={problem}
          traceResult={currentTrace} tracePending={traceLine !== undefined && !currentTrace}
          record={currentMysql?.record} recordPending={mysqlLine !== undefined && !currentMysql} recordError={currentMysql?.error} onCopy={(row) => void copy(row)} onClose={() => { setInspector(false); inspectorToggle.current?.focus(); }} onSearch={(text) => { if (!disabled) findAll(text); }}
          onFilter={(filters) => {
            if (disabled) return;
            setSearch('');
            setTextFilterDrafts(filters);
            navigate({ ...allLinesQuery, filters });
            viewport.current?.focus({ preventScroll: true });
          }}
          backendEndpoint={activeEndpoint} filterDisabled={disabled} onFilterBackend={(endpoint) => {
            if (disabled) return;
            if (endpoint === activeEndpoint) { clearBackend(); return; }
            setSearch('');
            navigate({ ...allLinesQuery, backendEndpoint: endpoint });
            viewport.current?.focus({ preventScroll: true });
          }}/><EditorMinimap density={density} queryDensity={loading ? null : page.queryDensity} total={total ?? 0} selected={loading ? null : selected?.number ?? null} visible={loading ? null : visible} disabled={disabled} page={loading ? emptyPage : page} gaps={gaps} onJump={jump} onSelect={(row) => {
          if (disabled) return;
          setSelected(row);
          const element = viewport.current?.querySelector<HTMLElement>(`[data-editor-line="${row.number}"]`);
          element?.scrollIntoView({ block: 'center', inline: 'nearest' });
        }}/></>}</div>
      </div>
      <footer className="ll-editor__status"><span>UTF-8 · {format} · {selected ? `Ln ${nf.format(selected.number)}` : 'Sin selección'}</span>{activeEndpoint ? <span className="ll-editor__status-count">{busy || error ? '—' : `${nf.format(page.totalItems)} coincidencias`}</span> : related && <span className="ll-editor__status-count">{nf.format(count)} coincidencias{!route && !backend && !peakRange && !laravelException && ` (${percentage})`}</span>}<span role="status">{notice}</span><span>Lectura local · Ajuste {wrap ? 'activo' : 'inactivo'}</span></footer>
    </div>
  </dialog>;
}
