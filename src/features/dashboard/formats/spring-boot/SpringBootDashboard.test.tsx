import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import type { TableSession } from '../../../../core/logs/processing/tableSession';
import { DashboardScreen } from '../../DashboardScreen';

describe('Spring Boot dashboard rendering', () => {
  it('selects the dashboard after import and displays the chart and rankings', async () => {
    const file = new File([
      '2026-12-13T13:00:00.005Z ERROR 42 --- [orders] [main] com.example.Payment : Failed\n',
      'java.lang.IllegalStateException: Rejected\n',
      '2026-12-13T13:00:01.005Z WARN 42 --- [orders] [main] com.example.Orders : Retry',
    ], 'spring-orders.log');
    const result = await processLogFile(file);
    const markup = renderToStaticMarkup(
      <DashboardScreen file={file} result={result} session={{} as TableSession} onNewFile={() => undefined} />,
    );
    expect(markup).toContain('Spring Boot / Logback');
    expect(markup).toContain('Errores y avisos en el tiempo');
    expect(markup).toContain('Hora UTC');
    expect(markup).toContain('Ver datos del gráfico');
    expect(markup).toContain('Ver errores de com.example.Payment (1)');
    expect(markup).toContain('Ver errores de java.lang.IllegalStateException (1)');
    expect(markup).not.toContain('Formato sin dashboard');
  });
});
