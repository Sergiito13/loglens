import { copyMarkdown, printReport } from '../dashboard/components/report/reportActions';
import { useEffect, useRef, useState } from 'react';
import { RULE_LABELS, type ExportResult, type ExportSource } from '../../core/export/anonymize';
import type { AnonymizeResponse } from '../../workers/anonymize.worker';
import { normalizeReportOptions, type ReportOptions } from '../../core/logs/report/reportOptions';
import { ReportOptionsControl } from '../dashboard/components/report/ReportOptionsControl';
import '../dashboard/components/report/Report.css';
import './AnonymizedExport.css';

export function AnonymizedExport({ source, file, onClose }: {
  source: ExportSource; file?: File; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [whole, setWhole] = useState(false);
  const [options, setOptions] = useState<ReportOptions>(() => normalizeReportOptions(source.kind === 'report' ? source.options : undefined));
  const [snapshot, setSnapshot] = useState<{ source: ExportSource; file?: File; whole: boolean; options: ReportOptions; response: AnonymizeResponse } | null>(null);
  const [confirmedResult, setConfirmedResult] = useState<ExportResult | null>(null);
  const response = snapshot?.source === source && snapshot.file === file && snapshot.whole === whole && snapshot.options === options ? snapshot.response : null;
  const result = response?.ok ? response.result : null;
  const failed = response?.ok === false;
  const confirmed = result !== null && confirmedResult === result;
  const [status, setStatus] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    const worker = new Worker(new URL('../../workers/anonymize.worker.ts', import.meta.url), { type: 'module' });
    let active = true;
    worker.onmessage = (event: MessageEvent<AnonymizeResponse>) => {
      if (!active) return;
      setSnapshot({ source, file, whole, options, response: event.data });
    };
    worker.onerror = () => { if (active) setSnapshot({ source, file, whole, options, response: { ok: false } }); };
    worker.postMessage(source.kind === 'report' ? { ...source, options } satisfies ExportSource : whole && file ? { kind: 'file', file, format: source.format } satisfies ExportSource : source);
    return () => { active = false; worker.terminate(); };
  }, [source, whole, file, options]);
  const changeScope = (value: boolean) => {
    setSnapshot(null); setConfirmedResult(null); setStatus(''); setWhole(value);
  };
  const changeOptions = (value: ReportOptions) => {
    setSnapshot(null); setConfirmedResult(null); setStatus(''); setOptions(value);
  };
  const download = () => {
    if (!result || !confirmed) return;
    try {
      const url = URL.createObjectURL(new Blob([result.text], {type: result.filename.endsWith('.md') ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'}));
      const link = document.createElement('a');
      link.href = url; link.download = result.filename;
      document.body.append(link);
      try { link.click(); setStatus('Descarga local iniciada.'); }
      finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch { setStatus('No se pudo iniciar la descarga.'); }
  };
  return <dialog ref={dialog} className="ll-report-dialog ll-anonymize" aria-labelledby="ll-anonymize-title" onClose={event => { event.stopPropagation(); onClose(); }} onCancel={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    <header className="ll-report-heading">
      <div><p>PRIVACIDAD · EXPORTACIÓN LOCAL</p><h2 id="ll-anonymize-title">Exportación anonimizada</h2></div>
      <button type="button" className="ll-dash-new" onClick={() => dialog.current?.close()}>Cerrar</button>
    </header>
    <p className="ll-report-notice">Redacción automática por reglas. No garantiza anonimato: pueden quedar nombres, identificadores, rutas, contenidos codificados u otros datos sensibles. Revisa toda la salida antes de compartirla. El original permanece intacto.</p>
    {source.kind === 'rows' && <fieldset className="ll-anonymize-scope">
      <legend>Alcance de la exportación</legend>
      <label><input type="radio" name="ll-export-scope" checked={!whole} onChange={() => changeScope(false)} /> Tramo cargado ({source.rows.length} líneas; conserva el orden, sin añadir huecos ocultos)</label>
      {file && <label><input type="radio" name="ll-export-scope" checked={whole} onChange={() => changeScope(true)} disabled={file.size > 4 * 1024 * 1024} /> Archivo completo UTF-8 (máximo 4 MiB; puede incluir líneas fuera del filtro)</label>}
    </fieldset>}
    {source.kind === 'report' && <ReportOptionsControl options={options} onChange={changeOptions} />}
    {source.kind === 'report' && <p className="ll-report-notice">Alcance: informe del análisis completo; nombre de origen y contexto parcial omitidos.</p>}
    {failed ? <p role="alert">No se pudo preparar una salida segura dentro del límite de 4 MiB. Selecciona un tramo de texto completo más pequeño.</p> :
      !result ? <p role="status">Aplicando reglas en el navegador…</p> :
      <>
        <div className="ll-anonymize-counts" aria-label="Sustituciones por regla">
          {Object.entries(RULE_LABELS).map(([key, label]) => <div key={key}><small>{label}</small><strong>{result.counts[key as keyof typeof RULE_LABELS]}</strong></div>)}
        </div>
        <p className="ll-report-notice">{result.lines.toLocaleString()} líneas · {result.filename} · Los recuentos son sustituciones, no personas ni secretos únicos.</p>
        <textarea readOnly value={result.text} aria-label="Vista previa anonimizada completa" spellCheck={false} />
        <label className="ll-anonymize-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmedResult(event.target.checked ? result : null)} /> He revisado la salida y entiendo que puede contener datos sensibles no detectados.</label>
      </>}
    <footer><div aria-live="polite">{status}</div>{source.kind === 'report' && <button type="button" className="ll-dash-new" disabled={!result?.text || !confirmed || failed} onClick={() => {
      if (!result || !confirmed) return;
      void copyMarkdown(result.text).then(() => setStatus('Informe redactado copiado.')).catch(() => setStatus('No se pudo copiar. Selecciona la salida redactada manualmente.'));
    }}>Copiar Markdown redactado</button>}{source.kind === 'report' && <button type="button" className="ll-dash-new" disabled={!result?.text || !confirmed || failed} onClick={() => {
      if (!result || !confirmed) return;
      try { printReport(result.text, 'Informe redactado de LogLens'); }
      catch { setStatus('No se pudo abrir la impresión local.'); }
    }}>Imprimir / guardar PDF</button>}<button type="button" className="ll-dash-new" disabled={!result?.text || !confirmed || failed} onClick={download}>Descargar anonimizado</button></footer>
  </dialog>;
}
