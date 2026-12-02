import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AmbientBackground } from '../../components/ui/AmbientBackground';
import type { EditorRequest, EditorResponse, EditorPage, EditorQuery, ExplorerLine } from '../../core/editor/types';
import type { NginxProblemSummary } from '../../core/logs/analysis/nginxProblemPatterns';
import { NGINX_PROBLEM_PATTERNS } from '../../core/logs/analysis/nginxProblemPatterns';
import { formatFileSize } from '../../core/utils/formatFileSize';
import { LogSyntax } from './components/LogSyntax';
import { EditorInspector } from './components/EditorInspector';
import { EditorLoading } from './components/EditorLoading';
import type { EditorProgressStage } from './components/EditorLoading';
import { EditorMinimap } from './components/EditorMinimap';
import type { VisibleLines } from './components/EditorMinimap';
import './LogExplorer.css';

interface Props { file: File; format: string; problem: NginxProblemSummary; totalRecords: number; onBack: () => void }
const nf = new Intl.NumberFormat('es-ES');
const initialQuery: EditorQuery = { mode: 'related', text: '', level: 'all' };
const CONTEXT_STEP = 80;
const emptyPage: EditorPage = { blocks: [], offset: 0, totalItems: 0, pageSize: 40, filtered: true, queryDensity: null };

function CopyIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>; }

export function LogExplorer({ file, format, problem, totalRecords, onBack }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const pendingGap = useRef<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [matchCount, setMatchCount] = useState<number | null>(null);
  const [density, setDensity] = useState<number[]>([]);
  const [progress, setProgress] = useState<{ stage: EditorProgressStage; percent: number }>({ stage: 'index', percent: 0 });
  const [page, setPage] = useState<EditorPage>(emptyPage);
  const [query, setQuery] = useState<EditorQuery>(initialQuery);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [target, setTarget] = useState('');
  const [wrap, setWrap] = useState(true);
  const [selected, setSelected] = useState<ExplorerLine | null>(null);
  const [notice, setNotice] = useState('');
  const [inspector, setInspector] = useState(true);
  const [visible, setVisible] = useState<VisibleLines | null>(null);
  const [gaps, setGaps] = useState<Record<string, ExplorerLine[]>>({});
  const name = NGINX_PROBLEM_PATTERNS.find((item) => item.id === problem.id)?.label ?? problem.id;
  const count = matchCount ?? problem.count;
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
    const fail = (message: string) => { setError(message); setBusy(false); if (pendingGap.current === null) { setPage(emptyPage); setSelected(null); setGaps({}); } pendingGap.current = null; };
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
          const request: EditorRequest = { type: 'page', id: ++requestId.current, query: initialQuery, offset: 0 };
          instance?.postMessage(request);
        } else if (message.type === 'page' && message.id === requestId.current) {
          setPage(message.page); setBusy(false); setGaps({});
          const firstLine = message.page.blocks.find((block) => block.kind === 'line');
          setSelected(firstLine?.kind === 'line' ? firstLine.row : null);
          viewport.current?.scrollTo({ top: 0, left: 0 });
        } else if (message.type === 'context' && message.id === requestId.current) {
          const key = pendingGap.current;
          pendingGap.current = null;
          if (key) setGaps((old) => ({ ...old, [key]: [...(old[key] ?? []), ...message.lines] }));
          setBusy(false);
        } else if (message.type === 'error' && (message.id === undefined || message.id === requestId.current)) fail(message.message);
      };
      instance.onerror = () => fail('No se pudo ejecutar el motor del editor.');
      instance.onmessageerror = () => fail('No se pudo leer la respuesta del motor.');
      const request: EditorRequest = { type: 'open', file, problem: problem.id };
      instance.postMessage(request);
    } catch (cause) { fail(cause instanceof Error ? cause.message : String(cause)); }
    return () => { instance?.terminate(); worker.current = null; };
  }, [file, problem.id]);

  // Measure only rows physically intersecting the current viewport, not the whole page.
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

  const navigate = (next: EditorQuery, offset = 0) => {
    if (!worker.current || total === null || busy) return;
    setQuery(next); setBusy(true); setError(''); setNotice('');
    setProgress({ stage: 'page', percent: 0 });
    const request: EditorRequest = { type: 'page', id: ++requestId.current, query: next, offset };
    worker.current.postMessage(request);
  };
  const jump = (line: number) => {
    if (total === null || !Number.isSafeInteger(line) || line < 1 || line > total) { setNotice('Introduce un número de línea válido.'); return; }
    setSearch(''); navigate({ mode: 'all', text: '', level: 'all' }, line - 1);
  };
  const goTo = (event: FormEvent) => { event.preventDefault(); jump(Number(target)); };
  const findAll = (text: string) => { setSearch(text); navigate({ mode: 'all', text, level: 'all' }); };
  const toggleGap = (first: number, last: number, more = false) => {
    if (!worker.current || busy) return;
    const key = `${first}-${last}`;
    if (gaps[key] && !more) { setGaps((old) => { const next = { ...old }; delete next[key]; return next; }); return; }
    const start = first + (gaps[key]?.length ?? 0);
    if (start > last) return;
    pendingGap.current = key; setBusy(true); setError(''); setProgress({ stage: 'context', percent: 0 });
    const request: EditorRequest = { type: 'context', id: ++requestId.current, first: start, count: Math.min(CONTEXT_STEP, last - start + 1) };
    worker.current.postMessage(request);
  };
  const copy = async (row: ExplorerLine) => {
    if (row.truncated) return;
    try { await navigator.clipboard.writeText(row.text); setNotice(`Línea ${nf.format(row.number)} copiada.`); }
    catch { setNotice('No se pudo acceder al portapapeles.'); }
  };
  const exportPage = () => {
    const rows = page.blocks.flatMap((block) => block.kind === 'line' ? [block.row] : (gaps[`${block.first}-${block.last}`] ?? []));
    if (!rows.length || rows.some((row) => row.truncated)) { setNotice('No se puede exportar una página vacía o con líneas parciales.'); return; }
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.text).join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${file.name}.pagina.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Registros visibles exportados.');
  };
  const renderLine = (row: ExplorerLine) => <div key={row.number} data-editor-line={row.number} className={`ll-editor__row${row.related ? ' ll-editor__row--match' : ''}${selected?.number === row.number ? ' ll-editor__row--selected' : ''}`}>
    <button className="ll-editor__gutter" type="button" aria-label={`Seleccionar línea ${row.number}`} aria-pressed={selected?.number === row.number} onClick={() => { setSelected(row); setInspector(true); }}>{row.number}</button>
    <code onClick={() => { setSelected(row); setInspector(true); }}><LogSyntax text={row.text || ' '} problem={row.related ? problem.id : undefined} query={query.text}/>{row.truncated && <span className="ll-editor__truncated"> [vista parcial]</span>}</code>
    <button className="ll-editor__copy" type="button" disabled={row.truncated} title="Copiar registro" aria-label={`Copiar línea ${row.number}`} onClick={() => void copy(row)}><CopyIcon /></button>
  </div>;
  const loading = busy && !error && progress.stage !== 'context';
  const firstItem = page.totalItems ? page.offset + 1 : 0;
  const lastItem = Math.min(page.totalItems, page.offset + page.pageSize);
  const label = page.filtered ? 'coincidencias' : 'líneas';
  const disabled = busy || total === null;
  return <dialog className="ll-editor" ref={dialog} onCancel={(event) => { event.preventDefault(); onBack(); }} onKeyDown={(event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); searchInput.current?.focus(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'g') { event.preventDefault(); document.getElementById('ll-editor-line-target')?.focus(); }
  }} aria-label="LogLens Editor">
    <AmbientBackground />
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
            Volver al dashboard
          </button>
        </div>
      </header>
      <div className="ll-editor__file"><div className="ll-editor__filename"><div><h1>{file.name}</h1><p>{formatFileSize(file.size)} · {format} · {total === null ? 'Indexando…' : `${nf.format(total)} líneas`}</p></div></div><div className="ll-editor__summary"><div><small>Problema seleccionado</small><strong className="ll-editor__problem">{name}</strong></div><div><small>Coincidencias</small><strong className="ll-editor__count">{nf.format(count)}</strong></div><div><small>De registros válidos</small><strong>{percentage}</strong></div></div></div>
      <div className={`ll-editor__layout${inspector ? '' : ' ll-editor__layout--wide'}`}>
        <main className="ll-editor__workspace">
          <div className="ll-editor__tabs"><button type="button" aria-pressed={query.mode === 'related'} disabled={disabled} onClick={() => { setSearch(''); navigate(initialQuery); }}>Registros relacionados</button><button type="button" aria-pressed={query.mode === 'all'} disabled={disabled} onClick={() => { setSearch(''); navigate({ mode: 'all', text: '', level: 'all' }); }}>Archivo completo</button>{!inspector && <button className="ll-editor__show-inspector" type="button" onClick={() => setInspector(true)}>Mostrar inspector</button>}</div>
          <div className="ll-editor__toolbar">
            <form className="ll-editor__search" onSubmit={(event) => { event.preventDefault(); navigate({ ...query, text: search }); }}><input ref={searchInput} type="search" aria-label="Buscar registros" placeholder="Buscar IP, mensaje, ruta…" value={search} disabled={disabled} onChange={(event) => setSearch(event.target.value)} /><button type="submit" disabled={disabled}>Buscar</button></form>
            <select aria-label="Filtrar severidad" disabled={disabled} value={query.level} onChange={(event) => navigate({ ...query, level: event.target.value })}><option value="all">Severidad: todas</option>{['debug','info','notice','warn','error','crit','alert','emerg'].map((level) => <option key={level} value={level}>{level.toUpperCase()}</option>)}</select>
            {(query.text || query.level !== 'all') && <button type="button" disabled={disabled} onClick={() => { setSearch(''); navigate({ ...query, text: '', level: 'all' }); }}>Limpiar</button>}
            <form className="ll-editor__jump" onSubmit={goTo}><label htmlFor="ll-editor-line-target">Ir a línea</label><input id="ll-editor-line-target" inputMode="numeric" value={target} disabled={disabled} onChange={(event) => setTarget(event.target.value)} placeholder="N.º"/><button type="submit" disabled={disabled}>Ir</button></form>
            <button type="button" aria-pressed={wrap} onClick={() => setWrap((value) => !value)}>Ajuste {wrap ? 'ON' : 'OFF'}</button><button type="button" disabled={disabled || !page.totalItems} onClick={exportPage}>Exportar página</button>
          </div>
          <div className="ll-editor__scope"><span>{query.mode === 'related' ? name : 'Archivo original'}{query.text ? ` · búsqueda: ${query.text}` : ''}</span><span>{busy ? (total === null ? `${progress.stage === 'matches' ? 'Localizando coincidencias' : 'Indexando archivo'}… ${progress.percent}%` : progress.stage === 'search' ? `Buscando… ${progress.percent}%` : progress.stage === 'context' ? 'Cargando contexto…' : 'Cargando registros…') : `${nf.format(page.totalItems)} ${label} · archivo completo`}</span></div>
          <div className={`ll-editor__viewport${wrap ? ' ll-editor__viewport--wrap' : ''}`} ref={viewport} tabIndex={0} aria-label="Registros originales" aria-busy={busy}>
            {error && <div role="alert" className="ll-editor__message">{error}</div>}
            {loading && <EditorLoading stage={progress.stage} percent={progress.percent} fileName={file.name} fileSize={formatFileSize(file.size)} />}
            {!busy && total !== null && !page.totalItems && !error && <div className="ll-editor__message">No se encontraron registros para esta consulta.</div>}
            {!loading && page.blocks.map((block) => {
              if (block.kind === 'line') return renderLine(block.row);
              const key = `${block.first}-${block.last}`; const opened = gaps[key]; const length = block.last - block.first + 1;
              return <div key={key} className="ll-editor__fold"><button type="button" className="ll-editor__fold-button" disabled={busy} aria-expanded={!!opened} onClick={() => toggleGap(block.first, block.last)}><span aria-hidden="true">{opened ? '⌄' : '›'}</span><span>{opened ? 'Ocultar' : 'Mostrar'} líneas {nf.format(block.first)}–{nf.format(block.last)} <small>({nf.format(length)} {length === 1 ? 'línea' : 'líneas'})</small></span></button>{opened?.map(renderLine)}{opened && opened.length < length && <button className="ll-editor__more" type="button" disabled={busy} onClick={() => toggleGap(block.first, block.last, true)}>Mostrar {nf.format(Math.min(CONTEXT_STEP, length - opened.length))} más · {nf.format(length - opened.length)} pendientes</button>}</div>;
            })}
          </div>
          <div className="ll-editor__pager"><span>{loading ? 'Preparando registros…' : `${nf.format(firstItem)}–${nf.format(lastItem)} de ${nf.format(page.totalItems)} ${label}`}</span><div><button type="button" disabled={disabled || page.offset === 0} onClick={() => navigate(query, 0)}>Primera</button><button type="button" disabled={disabled || page.offset === 0} onClick={() => navigate(query, Math.max(0, page.offset - page.pageSize))}>Anterior</button><button type="button" disabled={disabled || lastItem >= page.totalItems} onClick={() => navigate(query, page.offset + page.pageSize)}>Siguiente</button><button type="button" disabled={disabled || lastItem >= page.totalItems} onClick={() => navigate(query, Math.floor((page.totalItems - 1) / page.pageSize) * page.pageSize)}>Última</button></div></div>
        </main>
        {inspector && <div className="ll-editor__side"><EditorInspector row={selected} problem={problem} onCopy={(row) => void copy(row)} onClose={() => setInspector(false)} onSearch={(text) => { if (!disabled) findAll(text); }}/><EditorMinimap density={density} queryDensity={loading ? null : page.queryDensity} total={total ?? 0} selected={loading ? null : selected?.number ?? null} visible={loading ? null : visible} disabled={disabled} page={loading ? emptyPage : page} gaps={gaps} onJump={jump} onSelect={(row) => {
          if (disabled) return;
          setSelected(row);
          const element = viewport.current?.querySelector<HTMLElement>(`[data-editor-line="${row.number}"]`);
          element?.scrollIntoView({ block: 'center', inline: 'nearest' });
        }}/></div>}
      </div>
      <footer className="ll-editor__status"><span>UTF-8 · {format} · {selected ? `Ln ${nf.format(selected.number)}` : 'Sin selección'}</span><span className="ll-editor__status-count">{nf.format(count)} coincidencias ({percentage})</span><span role="status">{notice}</span><span>Lectura local · Ajuste {wrap ? 'activo' : 'inactivo'}</span></footer>
    </div>
  </dialog>;
}
