import { describe, expect, it } from 'vitest';
import { detectFileFormat, detectLogFormat } from '../detection/detectLogFormat';
import { parseLogText } from './parseLogText';
import { processLogFile } from '../processing/processLogFile';
import { MYSQL_SLOW_QUERY_FORMAT, parseMysqlSlowQueryText } from './mysqlSlowQuery.parser';

const banner = [
  '/usr/sbin/mysqld, Version: 8.4.0 (MySQL Community Server - GPL). started with:',
  'Tcp port: 3306  Unix socket: /tmp/mysql.sock',
  'Time                 Id Command    Argument',
];
const time = '# Time: 2026-12-17T10:00:31.123456+01:00';
const user = '# User@Host: app[app] @ localhost [::1]  Id:    42';
const metrics = '# Query_time: 1.234567  Lock_time: 0.000002 Rows_sent: 2  Rows_examined: 4242';
const timestamp = 'SET timestamp=1797498030;';
const otherFormat = '2026-12-17T10:00:31.000000Z 0 [Error] [MY-010119] [Server] Aborting';
const sample = [
  time, user, metrics, 'use reporting;', timestamp,
  'SELECT id, label', '', "  FROM events WHERE label = 'a;b';",
];
const next = [time, user, metrics, timestamp, 'SELECT 1;'];
const text = (lines: string[]) => lines.join('\n');

describe('MySQL 8.x native FILE slow-query parser', () => {
  it('detects an actual file by content and preserves multiline SQL and physical lines', async () => {
    const content = '\uFEFF' + [...banner, ...sample, '', ...next].join('\r\n');
    expect(await detectFileFormat(new File([content], 'misc.txt'))).toMatchObject({
      format: MYSQL_SLOW_QUERY_FORMAT, confidence: 1, sampledLines: 15,
    });
    const parsed = parseLogText(content, MYSQL_SLOW_QUERY_FORMAT);
    expect(parsed.totalNonEmptyLines).toBe(15);
    expect(parsed.issues).toEqual([]);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0]).toMatchObject({
      lineNumber: 4, timestamp: '2026-12-17T09:00:31.123Z', level: 'SLOW',
      message: text(sample.slice(5)), raw: text(sample),
      metadata: {
        sourceTimestamp: time.slice(8), userHost: 'app[app] @ localhost [::1]', threadId: '42',
        database: 'reporting', queryStartEpochSeconds: 1797498030,
        queryTimeUs: 1234567, lockTimeUs: 2, rowsSent: 2, rowsExamined: 4242,
        endLineNumber: 11, statementKind: 'sql',
      },
    });
    expect(parsed.entries[1]).toMatchObject({ lineNumber: 13, metadata: { database: null, endLineNumber: 17 } });
  });

  it('preserves SQL comments, literal delimiters and real USE / SET queries', () => {
    const sql = ['/* test */', '# Time: business hours', '# Query_time: text in a comment',
      "SELECT 'SET timestamp=42;', 'use reporting;';"];
    const content = text([time, user, metrics, 'SET last_insert_id=2,insert_id=3,timestamp=1797498030;', ...sql,
      time, user, metrics, timestamp, 'use real_query;', time, user, metrics, timestamp, 'SET timestamp=3;']);
    expect(parseMysqlSlowQueryText(content).entries.map((entry) => entry.message)).toEqual([
      text(sql), 'use real_query;', 'SET timestamp=3;',
    ]);
  });

  it('supports native log_slow_extra suffixes and marks admin commands separately', () => {
    const extra = metrics + ' Thread_id: 42 Errno: 0 Killed: 0 Bytes_received: 2 Bytes_sent: 30 Start: 2026-12-17T09:00:30.000000Z End: 2026-12-17T09:00:31.123456Z';
    const content = text([time, user, extra, timestamp, '# administrator command: Quit;']);
    expect(detectLogFormat(content).format).toBe(MYSQL_SLOW_QUERY_FORMAT);
    expect(parseMysqlSlowQueryText(content).entries[0]).toMatchObject({
      message: '# administrator command: Quit;',
      metadata: { statementKind: 'administrator-command', rowsExamined: 4242 },
    });
  });

  it.each([
    time.replace('12-17', '02-30'),
    time.replace('+01:00', '+24:00'),
    metrics.replace('1.234567', '-1.000000'),
    metrics.replace('4242', '9007199254740993'),
  ])('rejects invalid date/offset/metrics and resumes cleanly at the next event (%s)', (damage) => {
    const bad = next.map((line) => line === (damage.startsWith('# Time:') ? time : metrics) ? damage : line);
    const parsed = parseMysqlSlowQueryText(text([...bad, ...next]));
    expect(parsed.entries.map((entry) => entry.lineNumber)).toEqual([6]);
    expect(parsed.issues.map((issue) => issue.lineNumber)).toEqual([1, 2, 3, 4, 5]);
  });

  it('reports an incomplete final statement without swallowing the previous event', () => {
    const parsed = parseMysqlSlowQueryText(text([...next, time, user, metrics, timestamp, 'SELECT']));
    expect(parsed.entries.map((entry) => entry.lineNumber)).toEqual([1]);
    expect(parsed.issues.map((issue) => issue.lineNumber)).toEqual([6, 7, 8, 9, 10]);
  });

  it('keeps scanning when a native restart banner appears between events', () => {
    const parsed = parseMysqlSlowQueryText(text([...next, ...banner, ...next]));
    expect(parsed.entries.map((entry) => entry.lineNumber)).toEqual([1, 9]);
    expect(parsed.issues).toEqual([]);
    const windows = [banner[0].replace('/usr/sbin/mysqld', 'mysqld.exe'), 'TCP Port: 3306, Named Pipe: MySQL', banner[2]];
    expect(detectLogFormat(text([...windows, ...next])).format).toBe(MYSQL_SLOW_QUERY_FORMAT);
    expect(parseMysqlSlowQueryText(text([...windows, ...next])).entries[0].lineNumber).toBe(4);
  });

  it('recognizes SQL cropped by the 50-line detector sample without parsing a truncated file as complete', async () => {
    const long = text([time, user, metrics, timestamp, 'SELECT', ...Array(70).fill('  col,'),
      '  last_col FROM sample;']);
    expect(await detectFileFormat(new Blob([long]))).toMatchObject({
      format: MYSQL_SLOW_QUERY_FORMAT, matchedLines: 50, sampledLines: 50,
    });
    const largeFile = new Blob([text([time, user, metrics, timestamp, 'SELECT', ...Array(100).fill('  long_column,'), 'final_column' + 'x'.repeat(70_000) + ';'])]);
    expect(await detectFileFormat(largeFile)).toMatchObject({ format: MYSQL_SLOW_QUERY_FORMAT, sampledLines: 50 });
    expect(parseMysqlSlowQueryText(long).entries).toHaveLength(1);
    expect(parseMysqlSlowQueryText(long.slice(0, -1)).entries).toHaveLength(0);
  });

  it.each([
    text(banner),
    text([time, user, metrics, timestamp]),
    text([metrics, timestamp, 'SELECT 1;']), // abbreviated header is out of v1 scope
    text(['# Time: notes', user, metrics, timestamp, 'SELECT 1;']),
    text(['date,user,query', '2026-12-17,app,SELECT 1']),
    text(['2026-12-17T09:00:31Z 42 Query SELECT 1']),
    text([...next, otherFormat]),
  ])('does not claim non-native, incomplete-header or mixed files (%s)', (content) => {
    expect(detectLogFormat(content).format).toBe('unknown');
  });

  it('does not silently treat an event as independent lines in the import pipeline', async () => {
    await expect(processLogFile(new File([text(next)], 'slow.log'))).rejects
      .toThrow('LogLens reconoce MySQL Slow Query Log, pero la importación aún no está habilitada.');
  });
  it('continues to identify a genuine MySQL error log separately', () => {
    expect(detectLogFormat(otherFormat).format).toBe('mysql-error');
    expect(parseMysqlSlowQueryText(otherFormat).entries).toEqual([]);
  });

  it('preserves microsecond and zero metrics without a positive-duration assumption', () => {
    const zero = '# Query_time: 0.000000  Lock_time: 0.000000 Rows_sent: 0  Rows_examined: 0';
    const [entry] = parseMysqlSlowQueryText(text([time, user, zero, timestamp, 'SELECT 1;'])).entries;
    expect(entry.metadata).toMatchObject({ queryTimeUs: 0, lockTimeUs: 0, rowsSent: 0, rowsExamined: 0 });
  });
});
