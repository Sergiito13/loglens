import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { clampItem, itemFromRatio, itemRatio } from '../../../core/editor/globalScroll';

interface Props {
  total: number;
  item: number;
  filtered: boolean;
  disabled: boolean;
  onScrollStep: (direction: -1 | 1, page: boolean) => void;
  onNavigate: (item: number) => void;
}

const nf = new Intl.NumberFormat('es-ES');
const HALF_THUMB = 13;

/** Global ordinal navigation: preview while dragging, request a window only on release. */
export function EditorGlobalScrollbar({ total, item, filtered, disabled, onScrollStep, onNavigate }: Props) {
  const [preview, setPreview] = useState<number | null>(null);
  const drag = useRef<{ pointer: number; delta: number } | null>(null);
  const unavailable = disabled || total < 2;
  const current = clampItem(preview ?? item, total);
  const ratio = itemRatio(current, total);
  const label = `${filtered ? 'Coincidencia' : 'Línea'} ${nf.format(total ? current + 1 : 0)} de ${nf.format(total)}`;
  const fromPointer = (event: PointerEvent<HTMLDivElement>, delta: number) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const inset = Math.min(HALF_THUMB, bounds.height / 2);
    const travel = bounds.height - 2 * inset;
    return travel > 0 ? itemFromRatio((event.clientY - bounds.top - inset - delta) / travel, total) : current;
  };
  return (
    <div
      className={`ll-editor__global-scroll${preview !== null ? ' is-dragging' : ''}`}
      role="scrollbar"
      aria-label={filtered ? 'Desplazamiento por coincidencias' : 'Desplazamiento por archivo completo'}
      aria-controls="ll-editor-viewport"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={Math.max(0, total - 1)}
      aria-valuenow={current}
      aria-valuetext={label}
      aria-disabled={unavailable}
      tabIndex={unavailable ? -1 : 0}
      title={label}
      onPointerDown={(event) => {
        if (unavailable || event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        const thumb = event.currentTarget.querySelector<HTMLElement>('.ll-editor__global-thumb');
        const bounds = thumb?.getBoundingClientRect();
        const delta = bounds && event.clientY >= bounds.top && event.clientY <= bounds.bottom
          ? event.clientY - (bounds.top + bounds.height / 2) : 0;
        drag.current = { pointer: event.pointerId, delta };
        event.currentTarget.setPointerCapture(event.pointerId);
        setPreview(fromPointer(event, delta));
      }}
      onPointerMove={(event) => {
        if (drag.current?.pointer === event.pointerId) setPreview(fromPointer(event, drag.current.delta));
      }}
      onPointerUp={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        const target = fromPointer(event, active.delta);
        drag.current = null;
        setPreview(null);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        if (!unavailable) onNavigate(target);
      }}
      onPointerCancel={(event) => {
        if (drag.current?.pointer === event.pointerId) { drag.current = null; setPreview(null); }
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointer === event.pointerId) { drag.current = null; setPreview(null); }
      }}
      onKeyDown={(event) => {
        if (unavailable || drag.current) return;
        switch (event.key) {
          case 'ArrowUp': case 'PageUp':
            event.preventDefault(); onScrollStep(-1, event.key === 'PageUp'); break;
          case 'ArrowDown': case 'PageDown':
            event.preventDefault(); onScrollStep(1, event.key === 'PageDown'); break;
          case 'Home': event.preventDefault(); onNavigate(0); break;
          case 'End': event.preventDefault(); onNavigate(total - 1); break;
        }
      }}
    >
      <div className="ll-editor__global-travel" aria-hidden="true">
        <span className="ll-editor__global-thumb" style={{ top: `${ratio * 100}%` }} />
        {preview !== null && <span className="ll-editor__global-tooltip" style={{ top: `${ratio * 100}%` }}>{label}</span>}
      </div>
    </div>
  );
}
