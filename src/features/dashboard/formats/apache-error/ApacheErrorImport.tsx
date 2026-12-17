import type { DashboardProps } from '../../types';

export function ApacheErrorImport({ result, onNewFile }: DashboardProps) {
  const format = new Intl.NumberFormat('es-ES');
  return <main className="ll-dash-page">
    <div className="ll-dash-container">
      <h1>Apache Error Log</h1>
      <p>{format.format(result.parsedLines)} eventos reconocidos · {format.format(result.invalidLines)} líneas no reconocidas</p>
      <button type="button" className="ll-dash-new" onClick={onNewFile}>Importar otro archivo</button>
    </div>
  </main>;
}
