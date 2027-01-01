import { useContext, useRef } from 'react';
import { ReportContext } from './ReportContext';

export function ReportButton() {
  const open = useContext(ReportContext);
  const menu = useRef<HTMLDetailsElement>(null);
  if (!open) return null;
  const closeMenu = () => { if (menu.current) menu.current.open = false; };
  return <div className="ll-report-split">
    <button type="button" className="ll-dash-new ll-report-button" onClick={() => { closeMenu(); open('original'); }}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5" />
      </svg>
      Generar informe
    </button>
    <details ref={menu} className="ll-report-split-menu" onKeyDown={event => {
      if (event.key === 'Escape' && menu.current?.open) {
        event.preventDefault(); event.stopPropagation(); closeMenu();
        menu.current?.querySelector('summary')?.focus();
      }
    }}>
      <summary className="ll-dash-new" aria-label="Opciones de informe" title="Opciones de informe"><span aria-hidden="true">▾</span></summary>
      <div className="ll-report-split-options">
        <button type="button" onClick={() => { closeMenu(); open('anonymous'); }}>Generar informe anonimizado</button>
        <button type="button" onClick={() => { closeMenu(); open('csv-original'); }}>Exportar tablas CSV</button>
        <button type="button" onClick={() => { closeMenu(); open('csv-anonymous'); }}>Exportar CSV anonimizado</button>
        <button type="button" onClick={() => { closeMenu(); open('html-original'); }}>Exportar informe HTML</button>
        <button type="button" onClick={() => { closeMenu(); open('html-anonymous'); }}>Exportar HTML anonimizado</button>
      </div>
    </details>
  </div>;
}
