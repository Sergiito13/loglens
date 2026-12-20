import { useMemo, useState } from 'react';
import type { LaravelExceptionScope } from '../../../../core/editor/types';
import { LARAVEL_LEVELS, laravelExceptionKey, laravelExceptionLabel } from '../../../../core/logs/parsers/laravelException';
import type { LogProcessingResult } from '../../../../core/logs/processing/types';

const number = new Intl.NumberFormat('es-ES');
const PAGE_SIZE = 5;

type Props = {
  ranking: NonNullable<LogProcessingResult['laravel']>['exceptionRanking'];
  onOpen: (scope: LaravelExceptionScope, trigger: HTMLButtonElement) => void;
};

export function LaravelExceptionPanel({ ranking: { groups, omittedEvents }, onOpen }: Props) {
  const [level, setLevel] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const ranking = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return groups.flatMap((group) => {
      const count = level ? group.levelCounts[level] ?? 0 : group.count;
      const location = laravelExceptionLabel(group);
      if (!count || !`${group.exceptionClass} ${location}`.toLowerCase().includes(needle)) return [];
      return [{ group, location, count }];
    }).sort((a, b) => b.count - a.count);
  }, [groups, level, search]);

  return (
    <section className="ll-dash-panel ll-laravel-panel ll-laravel-exceptions" aria-labelledby="laravel-ranking">
      <div className="ll-dash-table-heading">
        <div>
          <h2 id="laravel-ranking">Excepciones más frecuentes</h2>
          <p>Agrupadas por clase y ubicación en todo el archivo.</p>
        </div>
        <div className="ll-dash-controls">
          <input type="search" aria-label="Buscar por clase o ubicación" placeholder="Clase o ubicación" value={search}
            onChange={(event) => { setSearch(event.target.value); setLimit(PAGE_SIZE); }} />
          <select aria-label="Filtrar excepciones por nivel" value={level}
            onChange={(event) => { setLevel(event.target.value); setLimit(PAGE_SIZE); }}>
            <option value="">Todos los niveles</option>
            {LARAVEL_LEVELS.map((name) => <option key={name}>{name}</option>)}
          </select>
        </div>
      </div>
      {omittedEvents > 0 && (
        <p className="ll-dash-note">
          <strong>Clasificación parcial.</strong> Se omitieron {number.format(omittedEvents)} eventos del listado por el límite
          de grupos. Los recuentos mostrados son exactos.
        </p>
      )}
      {ranking.length ? (
        <ol className="ll-laravel-ranking">
          {ranking.slice(0, limit).map(({ group, location, count }) => (
            <li key={laravelExceptionKey(group)}>
              <button type="button" className="ll-laravel-group" onClick={(event) => onOpen({
                exceptionClass: group.exceptionClass, location: group.location, level: level || undefined,
              }, event.currentTarget)}>
                <span><strong>{group.exceptionClass}</strong><small>{location}</small></span>
                <span className="ll-laravel-group-count">{number.format(count)} {count === 1 ? 'evento' : 'eventos'}</span>
                <span className="ll-laravel-group-action">Ver registros</span>
              </button>
            </li>
          ))}
        </ol>
      ) : <p className="ll-dash-empty" role="status">{groups.length ? 'No hay excepciones para estos filtros.' : 'No se detectaron excepciones con clase identificable.'}</p>}
      {ranking.length > limit && (
        <button type="button" className="ll-dash-new ll-laravel-more" onClick={() => setLimit((value) => value + PAGE_SIZE)}>
          Mostrar más excepciones
        </button>
      )}
    </section>
  );
}
