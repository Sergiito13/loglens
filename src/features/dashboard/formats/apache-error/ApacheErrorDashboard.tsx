import { useState } from 'react';
import { APACHE_ERROR_FORMAT } from '../../../../core/logs/parsers/apacheError.parser';
import type { ApacheErrorDashboardSummary } from '../../../../core/logs/analysis/apacheErrorDashboardSummary';
import type { EditorFilterValues } from '../../../../core/editor/adapters/types';
import { formatFileSize } from '../../../../core/utils/formatFileSize';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardHeader } from '../../components/DashboardHeader';
import { DashboardLayout } from '../../components/DashboardLayout';
import { MetricCard } from '../../components/MetricCard';
import type { DashboardProps } from '../../types';
import './ApacheErrorDashboard.css';

type Target = { line?: number; filters?: EditorFilterValues };
const number = new Intl.NumberFormat('es-ES');

function Ranking({ id, title, filter, ranking, onOpen }: {
  id: string;
  title: string;
  filter: 'apacheCode' | 'module';
  ranking: ApacheErrorDashboardSummary['codes'];
  onOpen: (target: Target) => void;
}) {
  return <section className="ll-dash-panel" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    <p>Hasta 10 grupos. Pulsa uno para ver sus errores en el editor.</p>
    {ranking.groups.length ? <ol className="ll-apache-list">{ranking.groups.map(({ name, count }) => <li key={name}>
      <button type="button" onClick={() => onOpen({ filters: { severity: 'failure', [filter]: name } })}>
        <span>{name}</span><strong>{number.format(count)}</strong>
      </button>
    </li>)}</ol> : <p className="ll-dash-empty">No hay errores para este desglose.</p>}
    {ranking.omittedEvents > 0 && <p className="ll-dash-note">
      Desglose parcial: {number.format(ranking.omittedEvents)} errores superaron el límite de grupos. Los totales no cambian.
    </p>}
  </section>;
}

export function ApacheErrorDashboard({ file, result, summary, onNewFile }: DashboardProps & { summary: ApacheErrorDashboardSummary }) {
  const [editor, setEditor] = useState<Target | null>(null);
  return <DashboardLayout>
    <DashboardHeader onNewFile={onNewFile} />
    <section className="ll-dash-intro">
      <div><h1>Apache Error Log</h1><p>Encuentra qué módulos fallan y abre el registro que lo explica.</p></div>
      <div className="ll-dash-file">
        <strong>{file.name}</strong><span>{formatFileSize(file.size)}</span>
        <button type="button" className="ll-dash-new" onClick={() => setEditor({})}>Abrir en el editor</button>
      </div>
    </section>
    <section className="ll-dash-metrics" aria-label="Resumen de Apache">
      <MetricCard label="Eventos" value={result.parsedLines} detail="Registros válidos" icon="file" tone="violet" />
      <MetricCard label="Errores" value={summary.failures} detail="Niveles error, crit, alert y emerg" icon="error" tone="pink" />
      <MetricCard label="Avisos" value={summary.warnings} detail="Nivel warn" icon="warning" tone="orange" />
      <MetricCard label="Líneas no reconocidas" value={result.invalidLines} detail="Fuera del total de eventos" icon="critical" tone="purple" />
    </section>
    <div className="ll-apache-rankings">
      <Ranking id="apache-codes" title="Errores por código AH" filter="apacheCode" ranking={summary.codes} onOpen={setEditor} />
      <Ranking id="apache-modules" title="Errores por módulo" filter="module" ranking={summary.modules} onOpen={setEditor} />
    </div>
    <section className="ll-dash-panel" aria-labelledby="apache-recent">
      <h2 id="apache-recent">Últimos errores del archivo</h2>
      {summary.recent.length ? <ol className="ll-apache-list">{summary.recent.map(({ line, level, message, module, code }) => <li key={line}>
        <button type="button" onClick={() => setEditor({ line })} aria-label={'Abrir error en línea ' + number.format(line)}>
          <span>{message}<small>{module} · {level}{code ? ' · ' + code : ''}</small></span><strong>Línea {number.format(line)}</strong>
        </button>
      </li>)}</ol> : <p className="ll-dash-empty">No hay errores en este archivo.</p>}
    </section>
    {editor && <LogExplorer file={file} formatId={APACHE_ERROR_FORMAT} format="Apache Error Log" problem={null}
      totalRecords={result.parsedLines} initialFilters={editor.filters} initialLine={editor.line} onBack={() => setEditor(null)} />}
  </DashboardLayout>;
}
