import { ReportButton } from './report/ReportButton';
import type { ReactNode } from 'react';

interface DashboardHeaderProps {
  actions?: ReactNode;
  onNewFile: () => void;
}

export function DashboardHeader({ onNewFile, actions }: DashboardHeaderProps) {
  return (
    <header className="ll-dash-header">
      <div className="ll-dash-identity">
        <img src="/LogLens_loglens-horizontal.svg" alt="LogLens" />

        <span className="ll-dash-title-pill">Resultados del análisis</span>
      </div>

      <div className="ll-dash-header-actions">
        {actions}
        <ReportButton />
        <ImportButton onNewFile={onNewFile} />
      </div>
    </header>
  );
}

function ImportButton({ onNewFile }: Pick<DashboardHeaderProps, 'onNewFile'>) {
  return <button type="button" className="ll-dash-new" onClick={onNewFile}>+ Importar otro archivo</button>;
}
