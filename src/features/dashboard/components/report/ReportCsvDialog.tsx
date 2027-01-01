import { useEffect, useMemo, useRef, useState } from 'react';
import { RULE_LABELS } from '../../../../core/export/anonymize';
import { availableCsvTables, type CsvReportResult, type CsvReportSource, type CsvTableId } from '../../../../core/logs/report/reportCsv';
import { reportDetails } from '../../../../core/logs/report/reportData';
import type { CsvWorkerRequest, CsvWorkerResponse } from '../../../../workers/reportCsv.worker';
import type { DashboardProps } from '../../types';
import '../../../export/AnonymizedExport.css';
import './ReportCsvDialog.css';

export function ReportCsvDialog({ file, result, anonymous, onClose }: Pick<DashboardProps, 'file' | 'result'> & { anonymous: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [table, setTable] = useState<CsvTableId | ''>('');
  const [prepared, setOutput] = useState<{ source: CsvReportSource; table: CsvTableId; anonymous: boolean; data: CsvReportResult } | null>(null);
  const [failure, setFailed] = useState<{ source: CsvReportSource; table: CsvTableId; anonymous: boolean } | null>(null);
  const [confirmedOutput, setConfirmed] = useState<CsvReportResult | null>(null);
  const [status, setStatus] = useState('');
  // Do not collect raw context, re-read the file, generate Markdown, or send log entries.
  const source = useMemo<CsvReportSource | null>(() => {
    const analysis = result.reportAnalysis;
    return analysis ? { filename: file.name, format: result.format,
      analysis: { ...analysis, mainError: analysis.mainError && { ...analysis.mainError, metadata: {} } },
      details: reportDetails(result) } : null;
  }, [file, result]);
  const options = source ? availableCsvTables(source) : [];
  const selected = options.find(option => option.id === table);
  const output = prepared && prepared.source === source && prepared.table === table && prepared.anonymous === anonymous ? prepared.data : null;
  const confirmed = output !== null && confirmedOutput === output;
  const failed = failure?.source === source && failure?.table === table && failure?.anonymous === anonymous;
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!source || !table) return;
    let active = true;
    let worker: Worker | undefined;
    const request = { source, table, anonymous };
    const fail = () => { if (active) setFailed(request); worker?.terminate(); };
    // Defer external worker startup; errors are generic and cannot disclose source data.
    void Promise.resolve().then(() => {
      if (!active) return;
      worker = new Worker(new URL('../../../../workers/reportCsv.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<CsvWorkerResponse>) => {
        if (!active) return;
        if (event.data.ok) { setOutput({ ...request, data: event.data.result }); worker?.terminate(); }
        else fail();
      };
      worker.onerror = fail;
      worker.postMessage(request satisfies CsvWorkerRequest);
    }).catch(fail);
    return () => { active = false; worker?.terminate(); };
  }, [source, table, anonymous]);

  const choose = (value: string) => {
    setOutput(null); setFailed(null); setConfirmed(null); setStatus('');
    setTable(options.find(option => option.id === value)?.id ?? '');
  };
  const download = () => {
    if (!output || failed || (anonymous && !confirmed)) return;
    try {
      const url = URL.createObjectURL(new Blob([output.text], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url; link.download = output.filename;
      document.body.append(link);
      try { link.click(); setStatus('Descarga local iniciada.'); }
      finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch { setStatus('No se pudo iniciar la descarga CSV.'); }
  };

  return <dialog ref={dialog} className="ll-report-dialog ll-anonymize ll-report-csv" aria-labelledby="ll-report-csv-title" onClose={onClose}>
    <header className="ll-report-heading">
      <div><p>{anonymous ? 'PRIVACIDAD · EXPORTACIÓN LOCAL' : 'EXPORTACIÓN LOCAL · CSV'}</p><h2 id="ll-report-csv-title">{anonymous ? 'Tablas CSV anonimizadas' : 'Exportar tablas del informe'}</h2></div>
      <button type="button" className="ll-dash-new" onClick={() => dialog.current?.close()}>Cerrar</button>
    </header>
    <p className="ll-report-notice">Una tabla agregada por descarga. No se incluyen los registros originales ni el contexto literal; no se añade una columna con el archivo de origen. Las métricas y mensajes originales pueden contener datos sensibles. No es una exportación completa de los eventos del dashboard.</p>
    {anonymous && <p className="ll-report-notice">Redacción automática por las mismas reglas que el informe anonimizado. No garantiza anonimato: revisa la salida completa antes de compartir.</p>}
    {source?.analysis.rankingLimited && <p className="ll-report-notice">Ranking de errores no disponible: límite de memoria o longitud de mensajes. Los recuentos siguen disponibles.</p>}
    {!options.length ? <p role="status">No hay tablas disponibles para este informe.</p> :
      <fieldset className="ll-anonymize-scope">
        <legend>Selecciona una tabla</legend>
        <label htmlFor="ll-report-csv-table">Tabla del informe</label>
        <select id="ll-report-csv-table" value={table} onChange={event => choose(event.target.value)}>
          <option value="">Selecciona una tabla para preparar el CSV</option>
          {options.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}
        </select>
        {selected && <p className="ll-report-notice">{selected.scope}</p>}
      </fieldset>}
    <p className="ll-report-notice">UTF-8 con BOM, coma y salto CRLF. Los textos con riesgo de fórmula y enteros largos se protegen con apóstrofo. Para conservar identificadores y fechas exactos en hojas de cálculo, importa esas columnas como texto.</p>
    {failed ? <p role="alert">No se pudo preparar la tabla dentro del límite de 4 MiB de texto. No se ha truncado ni descargado ningún dato.</p> :
      table && !output ? <p role="status">Preparando la tabla en el navegador.</p> :
      output && <>
        {anonymous && <div className="ll-anonymize-counts" aria-label="Sustituciones por regla">
          {Object.entries(RULE_LABELS).map(([key,label]) => <div key={key}><small>{label}</small><strong>{output.counts[key as keyof typeof RULE_LABELS]}</strong></div>)}
        </div>}
        <p className="ll-report-notice">{output.rows.toLocaleString()} filas de datos · {output.filename}</p>
        <textarea readOnly value={output.text} aria-label={anonymous ? 'Vista previa CSV anonimizada completa' : 'Vista previa CSV completa'} spellCheck={false} />
        {anonymous && <label className="ll-anonymize-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked ? output : null)} /> He revisado la salida y entiendo que puede contener datos sensibles no detectados.</label>}
      </>}
    <footer><div aria-live="polite">{status}</div><button type="button" className="ll-dash-new" disabled={!output || failed || (anonymous && !confirmed)} onClick={download}>{anonymous ? 'Descargar CSV anonimizado' : 'Descargar CSV'}</button></footer>
  </dialog>;
}
