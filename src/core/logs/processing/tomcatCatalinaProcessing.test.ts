import { describe, expect, it } from 'vitest';
import { processLogFile } from './processLogFile';
import { acceptsLogFilename } from './logFileExtensions';
import { catalinaError, catalinaFixture, catalinaInfo, catalinaTrace } from '../parsers/fixtures/tomcatCatalinaFixture';

describe('Tomcat Catalina processing', () => {
  it('streams traces, exact physical counts, explicit severity and wall time', async () => {
    const file = new File([catalinaFixture, '\r\nbad'], 'catalina.2026-12-13.log');
    const onValidLine: number[] = [];
    const result = await processLogFile(file, { maxStoredEntries: 1, chunkSizeBytes: 13 }, (line) => onValidLine.push(line));
    expect(result).toMatchObject({
      format: 'tomcat-catalina', totalNonEmptyLines: 8, parsedLines: 7, invalidLines: 1,
      truncatedEntries: true, levelCounts: { INFO: 1, SEVERE: 1, WARNING: 1 },
      tomcatCatalina: { events: 3, eventsWithTrace: 1, eventsWithExceptionClass: 1, truncatedTraceEvents: 0 },
      reportAnalysis: { errorCount: 1, physicalLines: 8, hasZonelessDates: true, mainError: { line: 2, count: 1, level: 'SEVERE' } },
    });
    expect(result.entries).toHaveLength(1);
    expect(onValidLine).toEqual([1, 2, 7]);
    expect(result.tomcatCatalina?.dashboard.loggers.groups).toEqual([{ name: 'org.apache.catalina.core.StandardWrapperValve', count: 1 }]);
    expect(result.tomcatCatalina?.dashboard.exceptions.groups).toEqual([{ name: 'java.lang.IllegalStateException', count: 1 }]);
    expect(result.tomcatCatalina?.dashboard.trends.map(t => t.clock)).toEqual(['wall']);
    expect(result.springBoot).toBeUndefined();
  });

  it('validates catalina.out by content, not arbitrary .out', async () => {
    expect(acceptsLogFilename('catalina.out')).toBe(true);
    expect(acceptsLogFilename('catalina.out.1')).toBe(true);
    expect(acceptsLogFilename('console.out')).toBe(false);
    expect((await processLogFile(new File([catalinaFixture], 'catalina.out'))).format).toBe('tomcat-catalina');
    const spring = '2026-12-13T10:11:13.234Z ERROR 42 --- [main] com.example.App : Failed';
    await expect(processLogFile(new File([spring], 'catalina.out'))).rejects.toThrow('Tomcat JULI');
  });

  it('counts exact full-file events and bounds preview at 25 across 50,000 headers', async () => {
    const file = new File([(catalinaInfo + '\n').repeat(49_999), catalinaError + '\n', catalinaTrace.join('\n')], 'catalina.out');
    const result = await processLogFile(file);
    expect(result.tomcatCatalina).toMatchObject({ events: 50_000, eventsWithTrace: 1, eventsWithExceptionClass: 1 });
    expect(result.entries.length).toBeLessThanOrEqual(25);
    expect(result.invalidLines).toBe(0);
    expect(result.parsedLines).toBe(50_004);
    expect(result.reportAnalysis?.mainError?.line).toBe(50_000);
    expect(result.levelCounts).toEqual({ INFO: 49_999, SEVERE: 1 });
  });
});
