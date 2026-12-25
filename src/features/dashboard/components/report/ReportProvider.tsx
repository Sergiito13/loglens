import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DashboardProps } from '../../types';
import { collectReportData } from '../../../../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../../../../core/logs/report/generateMarkdownReport';
import { copyMarkdown, downloadMarkdown } from './reportActions';
import { ReportContext } from './ReportContext';
import './Report.css';

export function ReportProvider({ file, result, children }: Pick<DashboardProps, 'file' | 'result'> & { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [markdown, setMarkdown] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (opened) dialog.current?.showModal(); }, [opened]);
  const open = useCallback(() => {
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setMarkdown('');
    setStatus('');
    setLoading(true);
    setOpened(true);
    void collectReportData(file, result, next.signal).then(data => {
      if (!next.signal.aborted) setMarkdown(generateMarkdownReport(data));
    }).catch(() => {
      if (!next.signal.aborted) setStatus('No se pudo generar el informe.');
    }).finally(() => {
      if (!next.signal.aborted) setLoading(false);
    });
  }, [file, result]);

  return <ReportContext.Provider value={open}>
    {children}
    {opened && <dialog ref={dialog} className="ll-report-dialog" aria-labelledby="ll-report-title" onClose={() => { controller.current?.abort(); setOpened(false); }}>
      <header className="ll-report-heading">
        <div><p>EXPORTACIÓN LOCAL · MARKDOWN</p><h2 id="ll-report-title">Informe del análisis</h2></div>
        <button type="button" className="ll-dash-new" onClick={() => dialog.current?.close()} aria-label="Cerrar informe">Cerrar</button>
      </header>
      <p className="ll-report-notice">Tu archivo no sale del navegador. Revisa si hay datos sensibles antes de compartir el informe.</p>
      {loading ? <p role="status">Generando informe…</p> :
        <textarea readOnly value={markdown} aria-label="Vista previa del informe Markdown" spellCheck={false} />}
      <footer>
        <div role="status" aria-live="polite">{status}</div>
        <button type="button" className="ll-dash-new" disabled={!markdown} onClick={() => {
          void copyMarkdown(markdown).then(() => setStatus('Informe copiado.')).catch(() => setStatus('No se pudo copiar. Selecciona el texto y cópialo manualmente.'));
        }}>Copiar Markdown</button>
        <button type="button" className="ll-dash-new" disabled={!markdown} onClick={() => {
          try { downloadMarkdown(markdown, file.name); setStatus('Descarga del informe iniciada.'); }
          catch { setStatus('No se pudo descargar el informe.'); }
        }}>Descargar .md</button>
      </footer>
    </dialog>}
  </ReportContext.Provider>;
}

