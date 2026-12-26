import { describe, expect, it } from 'vitest';
import { parseTomcatCatalinaLine, parseTomcatCatalinaText, createTomcatCatalinaRecordReader } from './tomcatCatalina.parser';
import { detectLogFormat } from '../detection/detectLogFormat';
import { catalinaError, catalinaFixture, catalinaInfo, catalinaTrace } from './fixtures/tomcatCatalinaFixture';

describe('Tomcat Catalina JULI', () => {
  it('parses the native class/method, explicit level and zone-less date without browser timezone', () => {
    expect(parseTomcatCatalinaLine(catalinaError, 8)).toMatchObject({
      lineNumber: 8, level: 'SEVERE', message: 'Petición fallida',
      timestamp: '2026-12-13T10:11:13.234',
      metadata: { thread: 'http-nio-8080-exec-1', logger: 'org.apache.catalina.core.StandardWrapperValve', method: 'invoke' },
    });
    expect(parseTomcatCatalinaLine(catalinaError.replace('13-Dec', '31-Feb'), 1)).toBeNull();
    expect(parseTomcatCatalinaLine(catalinaError.replace('10:11:13', '25:11:13'), 1)).toBeNull();
    expect(parseTomcatCatalinaLine(catalinaError.replace('SEVERE', 'ERROR'), 1)).toBeNull();
  });

  it('groups only indented, recognizable adjacent traces and preserves physical lines', () => {
    const result = parseTomcatCatalinaText([catalinaError, ...catalinaTrace, '  unrelated', catalinaTrace[1],
      catalinaInfo, '', catalinaTrace[0], catalinaError, 'java.lang.RuntimeException: unindented'].join('\r\n'));
    expect(result.entries).toHaveLength(3);
    expect(result.entries[0].metadata).toMatchObject({ exceptionClass: 'java.lang.IllegalStateException', trace: catalinaTrace.join('\n'), endLineNumber: 5 });
    expect(result.issues.map(({ lineNumber }) => lineNumber)).toEqual([6, 7, 10, 12]);
    expect(result.totalNonEmptyLines).toBe(11);
  });

  it('retains the range and exception even with a zero trace preview budget', () => {
    const records: { lineNumber: number; metadata: Record<string, unknown> }[] = [];
    const reader = createTomcatCatalinaRecordReader({
      maxTraceChars: 0, onRecord({ entry }) { records.push(entry); },
      onIssue() { throw new Error('Invalid fixture'); },
    });
    [catalinaError, ...catalinaTrace].forEach((line, i) => reader.push(line, i + 1));
    reader.finish();
    expect(records[0].metadata).toMatchObject({ endLineNumber: 5, traceTruncated: true, exceptionClass: 'java.lang.IllegalStateException' });
  });

  it('detects native JULI while separating Spring Boot, access logs and generic Java', () => {
    const spring = '2026-12-13T10:11:13.234Z ERROR 42 --- [main] com.example.App : Failed';
    const access = '127.0.0.1 - - [13/Dec/2026:10:11:12 +0000] "GET / HTTP/1.1" 200 123';
    expect(detectLogFormat(catalinaFixture).format).toBe('tomcat-catalina');
    expect(detectLogFormat(spring).format).toBe('spring-boot');
    expect(detectLogFormat(catalinaFixture + '\n' + spring).format).toBe('unknown');
    expect(detectLogFormat(access).format).toBe('http-access');
    expect(detectLogFormat(catalinaInfo.replace('org.apache.catalina.startup.VersionLoggerListener', 'com.example.App')).format).toBe('unknown');
  });
});
