import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DashboardProps } from '../../types';
import { collectReportData } from '../../../../core/logs/report/collectReportData';
import { generateMarkdownReport } from '../../../../core/logs/report/generateMarkdownReport';
import type { ReportData } from '../../../../core/logs/report/reportData';
import { reportPreset, type ReportOptions } from '../../../../core/logs/report/reportOptions';
import type { ExportSource } from '../../../../core/export/anonymize';
import { AnonymizedExport } from '../../../export/AnonymizedExport';
import { ExportMenu } from '../../../export/ExportMenu';
import { copyMarkdown, downloadMarkdown, printReport } from './reportActions';
import { ReportContext, type ReportMode } from './ReportContext';
import { ReportCsvDialog } from './ReportCsvDialog';
import { ReportHtmlDialog } from './ReportHtmlDialog';
import { ReportOptionsControl } from './ReportOptionsControl';
import './Report.css';

export function ReportProvider({ file, result, children }: Pick<DashboardProps, 'file' | 'result'> & { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [options, setOptions] = useState<ReportOptions>(() => reportPreset('technical'));
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [anonymousSource, setAnonymousSource] = useState<ExportSource | null>(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<ReportMode | null>(null);
  const markdown = reportData ? generateMarkdownReport(reportData, options) : '';

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (mode && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [mode, anonymousSource]);
  const close = () => {
    controller.current?.abort();
    setMode(null); setAnonymousSource(null); setReportData(null); setOptions(reportPreset('technical'));
  };
  const open = useCallback((nextMode: ReportMode) => {
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setOptions(reportPreset('technical'));
    setReportData(null);
    setAnonymousSource(null);
    setStatus('');
    setLoading(true);
    setMode(nextMode);
    if (nextMode === 'csv-original' || nextMode === 'csv-anonymous' || nextMode === 'html-original' || nextMode === 'html-anonymous') { setLoading(false); return; }
    void collectReportData(file, result, next.signal).then(data => {
      if (next.signal.aborted) return;
      if (nextMode === 'anonymous') {
        // The direct anonymized route never renders or creates raw Markdown.
        setAnonymousSource({ kind: 'report', data });
      } else {
        setReportData(data);
      }
    }).catch(() => {
      if (!next.signal.aborted) setStatus('No se pudo generar el informe.');
    }).finally(() => {
      if (!next.signal.aborted) setLoading(false);
    });
  }, [file, result]);

  return <ReportContext.Provider value={open}>
    {children}
    {(mode === 'csv-original' || mode === 'csv-anonymous') && <ReportCsvDialog file={file} result={result} anonymous={mode === 'csv-anonymous'} onClose={close} />}
    {(mode === 'html-original' || mode === 'html-anonymous') && <ReportHtmlDialog file={file} result={result} anonymous={mode === 'html-anonymous'} onClose={close} />}
    {mode === 'anonymous' && (anonymousSource
      ? <AnonymizedExport source={anonymousSource} onClose={close} />
      : <dialog ref={dialog} className="ll-report-dialog" aria-labelledby="ll-report-loading-title" onClose={close}>
        <header className="ll-report-heading"><div><p>PRIVACIDAD · EXPORTACIÓN LOCAL</p><h2 id="ll-report-loading-title">Preparando informe anonimizado</h2></div>
          <button type="button" className="ll-dash-new" onClick={() => dialog.current?.close()}>Cerrar</button></header>
        <p role="status">{loading ? 'Recopilando estadísticas localmente…' : status}</p>
      </dialog>)}
    {mode === 'original' && <dialog ref={dialog} className="ll-report-dialog" aria-labelledby="ll-report-title" onClose={close}>
      <header className="ll-report-heading">
        <div><p>EXPORTACIÓN LOCAL · MARKDOWN</p><h2 id="ll-report-title">Informe del análisis</h2></div>
        <button type="button" className="ll-dash-new" onClick={() => dialog.current?.close()} aria-label="Cerrar informe">Cerrar</button>
      </header>
      <p className="ll-report-notice">Tu archivo no sale del navegador. Revisa si hay datos sensibles antes de compartir el informe.</p>
      {reportData && <ReportOptionsControl options={options} onChange={value => { setOptions(value); setStatus(''); }} />}
      {loading ? <p role="status">Generando informe…</p> :
        <textarea readOnly value={markdown} aria-label="Vista previa del informe Markdown" spellCheck={false} />}
      <footer>
        <div role="status" aria-live="polite">{status}</div>
        <button type="button" className="ll-dash-new" disabled={!markdown} onClick={() => {
          void copyMarkdown(markdown).then(() => setStatus('Informe copiado.')).catch(() => setStatus('No se pudo copiar. Selecciona el texto y cópialo manualmente.'));
        }}>Copiar Markdown</button>
        <button type="button" className="ll-dash-new" disabled={!markdown} onClick={() => {
          try { printReport(markdown, 'Informe de LogLens'); }
          catch { setStatus('No se pudo abrir la impresión local.'); }
        }}>Imprimir / guardar PDF</button>
        <ExportMenu disabled={!markdown || !reportData} originalLabel="Exportar original (.md)" original={() => {
          try { downloadMarkdown(markdown, file.name); setStatus('Descarga del informe iniciada.'); }
          catch { setStatus('No se pudo descargar el informe.'); }
        }} anonymized={() => { if (reportData) setAnonymousSource({ kind: 'report', data: reportData, options }); }} />
      </footer>
      {anonymousSource && <AnonymizedExport source={anonymousSource} onClose={() => setAnonymousSource(null)} />}
    </dialog>}
  </ReportContext.Provider>;
}
