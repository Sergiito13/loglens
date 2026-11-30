export type EditorProgressStage = 'index' | 'matches' | 'search' | 'page' | 'context';

interface Props {
  stage: EditorProgressStage;
  percent: number;
  fileName: string;
  fileSize: string;
}

const details: Record<EditorProgressStage, { title: string; description: string; step: string }> = {
  index: { title: 'Preparando el explorador', description: 'Indexando las líneas del archivo original.', step: '01 / 02 · Indexación' },
  matches: { title: 'Preparando el explorador', description: 'Localizando los registros del problema seleccionado.', step: '02 / 02 · Coincidencias' },
  search: { title: 'Buscando registros', description: 'Consultando el archivo completo con los filtros activos.', step: 'Búsqueda global' },
  page: { title: 'Cargando registros', description: 'Recuperando las líneas solicitadas.', step: 'Lectura bajo demanda' },
  context: { title: 'Cargando contexto', description: 'Recuperando líneas originales.', step: 'Lectura bajo demanda' },
};

export function EditorLoading({ stage, percent, fileName, fileSize }: Props) {
  const detail = details[stage];
  const determinate = stage === 'index' || stage === 'matches' || stage === 'search';
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div className="ll-editor__loading">
      <div className="ll-editor__loading-inner">
        <div className="ll-editor__loading-symbol"><img src="/LogLens_loglens-symbol.svg" alt="" /></div>
        <div className="ll-editor__loading-step">{detail.step}</div>
        <h2>{detail.title}</h2>
        <p>{detail.description}</p>
        <div className="ll-editor__loading-progress-label"><span>Procesamiento local</span><strong>{determinate ? `${value}%` : 'En curso'}</strong></div>
        <div className={`ll-editor__loading-track${determinate ? '' : ' is-indeterminate'}`} role="progressbar" aria-label={detail.step} aria-valuemin={0} aria-valuemax={100} aria-valuenow={determinate ? value : undefined}>
          <span style={determinate ? { width: `${value}%` } : undefined} />
        </div>
        <div className="ll-editor__loading-file"><span>{fileName}</span><span>{fileSize} · Solo lectura</span></div>
      </div>
    </div>
  );
}
