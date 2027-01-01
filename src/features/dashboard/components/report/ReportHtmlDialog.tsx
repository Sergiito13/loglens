import { useEffect, useMemo, useRef, useState } from 'react';
import { RULE_LABELS } from '../../../../core/export/anonymize';
import { reportDetails } from '../../../../core/logs/report/reportData';
import type { HtmlReportResult, HtmlReportSource } from '../../../../core/logs/report/reportHtml';
import type { HtmlWorkerRequest, HtmlWorkerResponse } from '../../../../workers/reportHtml.worker';
import type { DashboardProps } from '../../types';
import '../../../export/AnonymizedExport.css';
import './ReportHtmlDialog.css';

export function ReportHtmlDialog({ file, result, anonymous, onClose }: Pick<DashboardProps, 'file' | 'result'> & { anonymous: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [prepared, setPrepared] = useState<{ source: HtmlReportSource; anonymous: boolean; output: HtmlReportResult } | null>(null);
  const [failure, setFailure] = useState<{ source: HtmlReportSource; anonymous: boolean } | null>(null);
  const [confirmed, setConfirmed] = useState<HtmlReportResult | null>(null);
  const [status, setStatus] = useState('');
  // As with CSV, use the existing complete aggregate, not a rescan or a raw log preview.
  const source = useMemo<HtmlReportSource | null>(() => {
    const analysis = result.reportAnalysis;
    return analysis ? { filename: file.name, format: result.format ?? 'Sin formato',
      analysis: { ...analysis, mainError: analysis.mainError && { ...analysis.mainError, metadata: {} } },
      details: reportDetails(result) } : null;
  }, [file,result]);
  const output = prepared?.source === source && prepared.anonymous === anonymous ? prepared.output : null;
  const failed = failure?.source === source && failure.anonymous === anonymous;
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!source) return;
    let active = true;
    let worker: Worker | undefined;
    const fail = () => { if (active) setFailure({source,anonymous}); worker?.terminate(); };
    void Promise.resolve().then(() => {
      if (!active) return;
      worker = new Worker(new URL('../../../../workers/reportHtml.worker.ts', import.meta.url), {type:'module'});
      worker.onmessage = (event: MessageEvent<HtmlWorkerResponse>) => {
        if (!active) return;
        if (event.data.ok) { setPrepared({source,anonymous,output:event.data.result}); worker?.terminate(); }
        else fail();
      };
      worker.onerror = fail;
      worker.postMessage({source,anonymous} satisfies HtmlWorkerRequest);
    }).catch(fail);
    return () => { active = false; worker?.terminate(); };
  }, [source,anonymous]);

  const download = () => {
    if (!output || failed || (anonymous && confirmed !== output)) return;
    try {
      const url = URL.createObjectURL(new Blob([output.html], {type:'text/html;charset=utf-8'}));
      const link = document.createElement('a');
      link.href=url; link.download=output.filename;
      document.body.append(link);
      try { link.click(); setStatus('Descarga local iniciada.'); }
      finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch { setStatus('No se pudo iniciar la descarga HTML.'); }
  };

  return <dialog ref={dialog} className="ll-report-dialog ll-anonymize ll-report-html" aria-labelledby="ll-report-html-title" onClose={onClose}>
    <header className="ll-report-heading"><div><p>{anonymous ? 'PRIVACIDAD · EXPORTACIÓN LOCAL' : 'EXPORTACIÓN LOCAL · HTML'}</p>
      <h2 id="ll-report-html-title">{anonymous ? 'Informe HTML anonimizado' : 'Informe HTML interactivo'}</h2></div>
      <button type="button" className="ll-dash-new" onClick={() => dialog.current?.close()}>Cerrar</button></header>
    <p className="ll-report-notice">Un archivo HTML autónomo con gráficos, búsqueda y tablas agregadas. Funciona sin conexión; no incluye registros originales ni contexto literal. Los filtros del visor no cambian los totales ni el contenido descargado.</p>
    {anonymous && <p className="ll-report-notice">Redacción automática por las mismas reglas que el informe anonimizado. No garantiza anonimato: limpia el filtro y revisa la salida completa antes de compartir.</p>}
    {!source ? <p role="status">No hay análisis disponible.</p> :
      failed ? <p role="alert">No se pudo preparar el HTML dentro del límite de 4 MiB de texto. No se ha truncado ni descargado ningún dato.</p> :
      !output ? <p role="status">Preparando el informe en el navegador…</p> :
      <>
        {anonymous && <div className="ll-anonymize-counts" aria-label="Sustituciones por regla">
          {Object.entries(RULE_LABELS).map(([key,label]) => <div key={key}><small>{label}</small><strong>{output.counts[key as keyof typeof RULE_LABELS]}</strong></div>)}
        </div>}
        <iframe title="Vista previa del informe HTML" sandbox="allow-scripts" srcDoc={output.html} />
        {anonymous && <label className="ll-anonymize-confirm"><input type="checkbox" checked={confirmed === output} onChange={event => setConfirmed(event.target.checked ? output : null)} /> He revisado la salida y entiendo que puede contener datos sensibles no detectados.</label>}
      </>}
    <footer><div aria-live="polite">{status}</div><button type="button" className="ll-dash-new" disabled={!output || failed || (anonymous && confirmed !== output)} onClick={download}>{anonymous ? 'Descargar HTML anonimizado' : 'Descargar HTML'}</button></footer>
  </dialog>;
}
