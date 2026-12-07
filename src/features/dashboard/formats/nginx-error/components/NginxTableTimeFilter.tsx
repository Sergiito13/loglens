import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  createTableTimeRange,
  formatTableTimeRange,
  type TableTimeRange,
} from '../../../../../core/logs/processing/tableTimeRange';

interface Props {
  value: TableTimeRange | null;
  firstTime?: number | null;
  lastTime?: number | null;
  onChange: (range: TableTimeRange | null) => void;
}

function logMinute(time: number | null | undefined) {
  // The aggregator already stores the file clock as UTC-shaped numeric fields.
  return time == null ? '' : new Date(time).toISOString().slice(0, 16);
}

export function NginxTableTimeFilter({ value, firstTime, lastTime, onChange }: Props) {
  const id = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function toggle() {
    if (open) {
      close();
      return;
    }
    setCustom(value !== null);
    setFrom(value?.from.slice(0, 16) ?? logMinute(firstTime));
    setThrough(value?.through.slice(0, 16) ?? logMinute(lastTime));
    setError('');
    setOpen(true);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!custom) {
      onChange(null);
      close();
      return;
    }
    const range = createTableTimeRange(from, through);
    if (!range) {
      setError(
        from && through && from > through
          ? 'La fecha y hora final no puede ser anterior a la inicial.'
          : 'Introduce una fecha y hora válida en ambos campos.',
      );
      return;
    }
    if (from !== value?.from || through !== value?.through) onChange(range);
    close();
  }

  const label = value ? formatTableTimeRange(value) : 'Rango de tiempo';
  const fullRange = value
    ? `${value.kind === 'error-peak' ? 'Pico de errores: ' : ''}${value.from.replace('T', ' ')} a ${value.through.replace('T', ' ')}`
    : undefined;

  return (
    <div
      className="ll-nginx-time-filter"
      ref={wrapper}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <div className={`ll-nginx-time-pill${value ? ' ll-nginx-time-pill--active' : ''}`}>
        <button
          type="button"
          className="ll-nginx-time-trigger"
          ref={trigger}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={value ? `Cambiar rango de tiempo: ${fullRange}` : undefined}
          title={fullRange}
          onClick={toggle}
        >
          {!value && (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7v5l3 2" />
            </svg>
          )}
          <span>{value?.kind === 'error-peak' ? 'Pico: ' : ''}{label}</span>
        </button>
        {value && (
          <button
            type="button"
            className="ll-nginx-time-clear"
            aria-label="Quitar rango de tiempo"
            title="Quitar rango de tiempo"
            onClick={() => {
              onChange(null);
              close();
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      {open && (
        <form
          className="ll-nginx-time-menu"
          id={id}
          onSubmit={apply}
          noValidate
          aria-label="Rango de tiempo del registro"
        >
          <fieldset>
            <legend>Hora del archivo</legend>
            <label className="ll-nginx-time-radio">
              <input
                type="radio"
                name={id}
                checked={!custom}
                onChange={() => {
                  setCustom(false);
                  setError('');
                }}
              />
              Todo el archivo
            </label>
            <label className="ll-nginx-time-radio">
              <input
                type="radio"
                name={id}
                checked={custom}
                onChange={() => {
                  setCustom(true);
                  setError('');
                }}
              />
              Intervalo personalizado
            </label>
          </fieldset>
          {custom && (
            <>
              <label className="ll-nginx-time-field">
                <span>Desde</span>
                <input
                  type="datetime-local"
                  value={from}
                  step={60}
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onChange={(event) => {
                    setFrom(event.target.value);
                    setError('');
                  }}
                />
              </label>
              <label className="ll-nginx-time-field">
                <span>Hasta</span>
                <input
                  type="datetime-local"
                  value={through}
                  step={60}
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onChange={(event) => {
                    setThrough(event.target.value);
                    setError('');
                  }}
                />
              </label>
            </>
          )}
          {error && (
            <p className="ll-nginx-time-error" id={`${id}-error`} role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="ll-nginx-detail-button ll-nginx-time-apply">
            Aplicar
          </button>
        </form>
      )}
    </div>
  );
}
