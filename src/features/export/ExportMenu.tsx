import { useRef } from 'react';
import './AnonymizedExport.css';

export function ExportMenu({ originalLabel, original, anonymized, disabled = false }: {
  originalLabel: string; original: () => void; anonymized: () => void; disabled?: boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const close = () => { if (details.current) details.current.open = false; };
  return <details className="ll-export-menu" ref={details} onKeyDown={event => {
    if (event.key === 'Escape' && details.current?.open) {
      event.preventDefault(); event.stopPropagation(); close();
      details.current.querySelector('summary')?.focus();
    }
  }}>
    <summary aria-disabled={disabled} onClick={event => { if (disabled) event.preventDefault(); }}>Exportar <span aria-hidden="true">▾</span></summary>
    <div className="ll-export-options">
      <button type="button" disabled={disabled} onClick={() => { close(); original(); }}>{originalLabel}</button>
      <button type="button" disabled={disabled} onClick={() => { close(); anonymized(); }}>Exportar anonimizado</button>
    </div>
  </details>;
}
