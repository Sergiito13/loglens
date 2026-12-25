import { useContext } from 'react';
import { ReportContext } from './ReportContext';

export function ReportButton() {
  const open = useContext(ReportContext);
  if (!open) return null;
  return <button type="button" className="ll-dash-new ll-report-button" onClick={open}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5" />
    </svg>
    Generar informe
  </button>;
}

