import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { catalinaFixture } from '../../../../core/logs/parsers/fixtures/tomcatCatalinaFixture';
import type { TableSession } from '../../../../core/logs/processing/tableSession';
import { DashboardScreen } from '../../DashboardScreen';

describe('Tomcat Catalina dashboard rendering', () => {
  it('uses the real import, native levels, source ranking and server wall time', async () => {
    const file = new File([catalinaFixture], 'catalina.out');
    const result = await processLogFile(file);
    const markup = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as TableSession} onNewFile={() => undefined} />);
    expect(markup).toContain('Apache Tomcat / Catalina');
    expect(markup).toContain('Nivel SEVERE');
    expect(markup).toContain('Nivel WARNING');
    expect(markup).toContain('Hora del registro (sin zona horaria)');
    expect(markup).toContain('Clases de origen con más errores');
    expect(markup).toContain('Ver errores de org.apache.catalina.core.StandardWrapperValve (1)');
    expect(markup).toContain('Ver errores de java.lang.IllegalStateException (1)');
    expect(markup).not.toContain('Hora UTC');
    expect(markup).not.toContain('Formato sin dashboard');
    expect(markup).toContain('Generar informe');
  });
});
