import type { TableSession } from './core/logs/processing/tableSession';
import { useEffect, useState } from 'react';

import type { LogProcessingResult } from './core/logs/processing/types';
import { LogExplorer } from './features/explorer/LogExplorer';
import { LARAVEL_FORMAT, LARAVEL_NAME } from './core/logs/parsers/laravel.parser';
import { DashboardScreen } from './features/dashboard/DashboardScreen';
import { ProcessingScreen } from './features/processing/ProcessingScreen';
import { UploadScreen } from './features/upload/UploadScreen';

/**
 * Retrasa la aparicion de la pantalla de progreso, NO el analisis.
 * Si el Worker termina antes, se abre el dashboard directamente.
 */
const PROGRESS_REVEAL_DELAY_MS = 300;

type AppView =
  | { screen: 'upload' }
  | { screen: 'laravel-editor'; file: File }
  | { screen: 'processing'; file: File; enableLaravel: boolean }
  | { screen: 'dashboard'; file: File; result: LogProcessingResult; session: TableSession };

export default function App() {
  const [view, setView] = useState<AppView>({ screen: 'upload' });
  const [showProcessing, setShowProcessing] = useState(false);

  useEffect(() => {
    if (view.screen !== 'processing') return;

    const timer = window.setTimeout(() => {
      setShowProcessing(true);
    }, PROGRESS_REVEAL_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [view]);

  const session = view.screen === 'dashboard' ? view.session : null;
  useEffect(() => () => session?.close(), [session]);

  // Opt-in development preview, without enabling Laravel in the normal upload flow.
  if (import.meta.env.DEV && view.screen === 'laravel-editor') {
    return <LogExplorer file={view.file} formatId={LARAVEL_FORMAT} format={LARAVEL_NAME} problem={null}
      totalRecords={0} backLabel="Volver a la carga" onBack={() => setView({ screen: 'upload' })} />;
  }

  if (view.screen === 'dashboard') {
    return (
      <DashboardScreen
        file={view.file}
        session={view.session}
        result={view.result}
        onNewFile={() => setView({ screen: 'upload' })}
      />
    );
  }

  const processingFile = view.screen === 'processing' ? view.file : null;
  const processing = processingFile !== null;
  const showUpload = !processing || !showProcessing;

  return (
    <>
      {/* Mantener UploadScreen montado durante los primeros 300 ms
          evita el parpadeo y conserva el archivo seleccionado. */}
      <div
        style={{ display: showUpload ? 'block' : 'none' }}
        aria-busy={processing && !showProcessing}
      >
        <div style={{ pointerEvents: processing ? 'none' : 'auto' }}>
          <UploadScreen
            onAnalyze={(file) => {
              if (processing) return;
              const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get('preview') : null;
              if (preview === 'laravel-editor') {
                setView({ screen: 'laravel-editor', file });
                return;
              }
              setShowProcessing(false);
              setView({ screen: 'processing', file, enableLaravel: preview === 'laravel-dashboard' });
            }}
          />
        </div>
      </div>

      {/* El Worker se ejecuta aunque su vista aun este oculta.
          Para archivos grandes, la pantalla aparece tras 300 ms. */}
      {processingFile && (
        <div style={{ display: showProcessing ? 'block' : 'none' }}>
          <ProcessingScreen
            file={processingFile}
            enableLaravel={view.screen === 'processing' && view.enableLaravel}
            onBack={() => setView({ screen: 'upload' })}
            onComplete={(result, session) =>
              setView({ screen: 'dashboard', file: processingFile, result, session })
            }
          />
        </div>
      )}
    </>
  );
}
