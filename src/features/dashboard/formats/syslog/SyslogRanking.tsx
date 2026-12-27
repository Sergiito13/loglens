import type { SyslogGroup } from '../../../../core/logs/analysis/syslogSummary';
const number = new Intl.NumberFormat('es-ES');

export function SyslogRanking({ title, description, groups, onOpen, omitted = 0 }: {
  title: string;
  description: string;
  groups: Omit<SyslogGroup,'warnings'>[];
  omitted?: number;
  onOpen: (group: Omit<SyslogGroup,'warnings'>, button: HTMLButtonElement) => void;
}) {
  const max = Math.max(1, ...groups.map(group => group.count));
  return <section className="ll-dash-panel" aria-label={title}>
    <div className="ll-dash-panel-heading"><div><h2>{title}</h2><p>{description}</p></div></div>
    {groups.length ? <ol className="ll-syslog-ranking">{groups.map(group =>
      <li key={group.name}>
        <button type="button" className="ll-syslog-row" onClick={event => onOpen(group, event.currentTarget)}>
          <span className="ll-syslog-row-main"><code>{group.name}</code>
            <span className="ll-syslog-bar" aria-hidden="true"><span style={{ width: (100 * group.count / max) + '%' }} /></span>
          </span>
          <span className="ll-syslog-count"><strong>{number.format(group.count)}</strong>
            <small>{number.format(group.errors)} errores</small></span>
        </button>
      </li>)}</ol> : <p className="ll-dash-muted">Sin datos identificables.</p>}
    {omitted > 0 && <p className="ll-dash-muted">{number.format(omitted)} eventos de grupos no registrados por el límite de cardinalidad; incluidos en los totales.</p>}
  </section>;
}
