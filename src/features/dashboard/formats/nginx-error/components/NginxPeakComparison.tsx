import { useEffect, useState } from 'react';
import { peakComparisonRanges, type PeakChange, type PeakWindow } from '../../../../../core/logs/processing/nginxPeakComparison';
import { formatTableTimeRange, type TableTimeRange } from '../../../../../core/logs/processing/tableTimeRange';
import type { CompareResponse, TableSession } from '../../../../../core/logs/processing/tableSession';

const nf = new Intl.NumberFormat('es-ES');

export type OpenPeakRecords = (row: PeakChange, range: TableTimeRange, trigger: HTMLButtonElement) => void;

export function NginxPeakComparison({ peak: { start, end }, session, onOpenRecords }: {
  peak: PeakWindow;
  session: TableSession;
  onOpenRecords: OpenPeakRecords;
}) {
  const [response, setResponse] = useState<CompareResponse>();
  useEffect(() => session.compare({ start, end }, setResponse), [session, start, end]);
  const { current, previous } = peakComparisonRanges({ start, end });
  const result = response?.result;

  return (
    <section className="ll-peak-comparison" id="ll-peak-comparison" aria-label="Comparación con el tramo anterior">
      <h3>Comparación con el tramo anterior</h3>
      <p>Anterior: {formatTableTimeRange(previous)} · Pico: {formatTableTimeRange(current)}</p>
      <div role="status">
        {!response ? 'Comparando tramos…' :
          response.error ? response.error :
          !result?.covered ? 'No hay datos para comparar: el archivo no cubre los dos tramos completos.' :
          !result.changes.length ? 'No aumentó ningún patrón de error reconocido.' : ''}
      </div>
      {result?.covered && result.changes.length > 0 && (
        <ul>
          {result.changes.map(row => (
            <li key={row.id}>
              <code>{row.label}</code>
              <span aria-label={`De ${row.previous} a ${row.current} registros`}>
                {nf.format(row.previous)} → <strong>{nf.format(row.current)}</strong>
              </span>
              <strong className="ll-peak-comparison__delta">+{nf.format(row.current - row.previous)}</strong>
              <button type="button" className="ll-nginx-timeline__show-peak ll-peak-comparison__editor"
                aria-label={`Ver registros de ${row.label} en este pico`} title="Abrir en el editor"
                onClick={event => onOpenRecords(row, current, event.currentTarget)}>
                <span aria-hidden="true">&lt;/&gt;</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
