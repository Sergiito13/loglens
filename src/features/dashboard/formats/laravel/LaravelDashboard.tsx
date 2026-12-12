import { useState } from 'react';
import type { LaravelExceptionScope } from '../../../../core/editor/types';
import { LARAVEL_FORMAT, LARAVEL_NAME } from '../../../../core/logs/parsers/laravel.parser';
import { LARAVEL_LEVELS, laravelExceptionKey, laravelExceptionLabel } from '../../../../core/logs/parsers/laravelException';
import type { LogProcessingResult } from '../../../../core/logs/processing/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { DashboardProps } from '../../types';
import './LaravelDashboard.css';

const number = new Intl.NumberFormat('es-ES');

type Props = DashboardProps & { summary: NonNullable<LogProcessingResult['laravel']> };

export function LaravelDashboard({ file, result, summary, onNewFile }: Props) {
  const [level, setLevel] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<LaravelExceptionScope | 'all' | null>(null);
  const { groups, omittedEvents } = summary.exceptionRanking;
  const needle = search.trim().toLowerCase();
  const ranking = groups.flatMap((group) => {
    const count = level ? group.levelCounts[level] ?? 0 : group.count;
    const location = laravelExceptionLabel(group);
    if (!count || !`${group.exceptionClass} ${location}`.toLowerCase().includes(needle)) return [];
    return [{ group, location, count }];
  }).sort((a, b) => b.count - a.count);

  return (
    <DashboardLayout>
      <DashboardHeader onNewFile={onNewFile} />
      <section className="ll-dash-intro">
        <div>
          <h1>Laravel / Monolog</h1>
          <p>Eventos y excepciones de todo el archivo.</p>
        </div>
        <div className="ll-dash-file">
          <strong>{file.name}</strong>
          <span>{formatFileSize(file.size)}</span>
          <button type="button" className="ll-dash-new" onClick={() => setSelected('all')}>
            Abrir en el editor
          </button>
        </div>
      </section>
      <section className="ll-dash-panel" aria-labelledby="laravel-levels">
        <div className="ll-dash-panel-heading">
          <div>
            <h2 id="laravel-levels">Eventos por nivel</h2>
            <p>{number.format(summary.events)} eventos en total. Cada excepción multilínea cuenta como un evento.</p>
          </div>
        </div>
        <dl className="ll-laravel-levels">
          {LARAVEL_LEVELS.map((name) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{number.format(result.levelCounts[name] ?? 0)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="ll-dash-panel" aria-labelledby="laravel-ranking">
        <div className="ll-dash-table-heading">
          <div>
            <h2 id="laravel-ranking">Excepciones por frecuencia</h2>
            <p>Por clase y ubicación exactas. «Ubicación desconocida» agrupa por clase cuando la cabecera carece de una ruta absoluta y línea reconocibles. La ubicación se lee de la cabecera de la excepción.</p>
          </div>
          <div className="ll-dash-controls">
            <input type="search" aria-label="Buscar por clase o ubicación" placeholder="Clase o ubicación" value={search}
              onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Filtrar excepciones por nivel" value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="">Todos los niveles</option>
              {LARAVEL_LEVELS.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>
        </div>
        {omittedEvents > 0 && (
          <p className="ll-dash-note">
            <strong>Clasificación truncada.</strong> Se conservaron los primeros grupos dentro del límite
            de memoria. Se omitieron {number.format(omittedEvents)} eventos del listado completo.
            Los recuentos de los grupos mostrados son exactos.
          </p>
        )}
        {ranking.length ? (
          <ol className="ll-laravel-ranking">
            {ranking.map(({ group, location, count }) => (
              <li key={laravelExceptionKey(group)}>
                <button type="button" className="ll-laravel-group" onClick={() => setSelected({
                  exceptionClass: group.exceptionClass, location: group.location, level: level || undefined,
                })}>
                  <span><strong>{group.exceptionClass}</strong><small>{location}</small></span>
                  <span>{number.format(count)} {count === 1 ? 'evento' : 'eventos'} →</span>
                </button>
              </li>
            ))}
          </ol>
        ) : <p className="ll-dash-empty" role="status">No hay grupos para estos filtros.</p>}
      </section>
      {selected && (
        <LogExplorer file={file} formatId={LARAVEL_FORMAT} format={LARAVEL_NAME} problem={null}
          totalRecords={summary.events} laravelException={selected === 'all' ? undefined : selected} onBack={() => setSelected(null)} />
      )}
    </DashboardLayout>
  );
}
