import { LARAVEL_LEVELS } from '../../../../core/logs/parsers/laravelException';

const number = new Intl.NumberFormat('es-ES');
const percent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const colors = ['#a4a8d7', '#ae72ff', '#81a8f5', '#ff9850', '#ee258f', '#b24bff', '#cf76f6', '#ff75a1'];

type Props = {
  counts: Record<string, number>;
  total: number;
  onOpen: (level: string, trigger: HTMLButtonElement) => void;
};

export function LaravelLevelPanel({ counts, total, onOpen }: Props) {
  return (
    <section className="ll-dash-panel ll-laravel-panel ll-laravel-distribution" aria-labelledby="laravel-levels">
      <div className="ll-dash-panel-heading">
        <div>
          <h2 id="laravel-levels">Distribución por nivel</h2>
          <p>Archivo completo</p>
        </div>
      </div>
      <ul className="ll-laravel-levels">
        {LARAVEL_LEVELS.map((level, index) => {
          const count = counts[level] ?? 0;
          const share = total ? count / total : 0;
          return (
            <li key={level}>
              <button type="button" className="ll-laravel-level"
                disabled={!count} aria-label={`Abrir ${level} en el editor · ${number.format(count)} eventos · ${percent.format(share)}`}
                onClick={(event) => onOpen(level, event.currentTarget)}>
                <span className="ll-laravel-level-name" style={{ color: colors[index] }}>{level}</span>
                <span className="ll-laravel-track" aria-hidden="true">
                  <span style={{ width: `${share * 100}%`, backgroundColor: colors[index] }} />
                </span>
                <strong>{number.format(count)}</strong>
                <small>{percent.format(share)}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
