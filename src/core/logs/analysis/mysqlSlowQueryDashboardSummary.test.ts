import { describe, expect, it } from 'vitest';
import { fingerprintMysqlSlowQuery } from './mysqlSlowQueryFingerprint';
import { MysqlSlowQueryDashboardAggregator } from './mysqlSlowQueryDashboardSummary';
import { processLogFile } from '../processing/processLogFile';
import type { LogEntry } from '../parsers/types';

describe('MySQL slow-query grouping', () => {
  it('groups literals and whitespace without changing identifier case or leaking literal text', () => {
    const first = fingerprintMysqlSlowQuery("select * FROM Orders WHERE amount = 9.1e3 AND name = 'O''Brian';");
    const second = fingerprintMysqlSlowQuery("SELECT *\nfrom Orders WHERE amount=0x40 AND name='private';");
    expect(first).toBe('SELECT * FROM Orders WHERE amount = ? AND name = ?');
    expect(second).toBe(first);
    expect(fingerprintMysqlSlowQuery("SELECT * FROM orders WHERE amount=1 AND name='private';")).not.toBe(first);
    expect(fingerprintMysqlSlowQuery('SELECT a <=> 1;')).not.toBe(fingerprintMysqlSlowQuery('SELECT a <= > 1;'));
  });

  it.each([
    "SELECT 'escape\\value';", 'SELECT "Ambiguous_identifier";', 'SELECT 1; SELECT 2;',
    'SELECT /*+ INDEX(t x) */ 1;', 'SELECT /*!80000 SQL_NO_CACHE */ 1;', "SELECT 'unclosed;",
  ])('does not group uncertain or semantically distinct syntax (%s)', (sql) => {
    expect(fingerprintMysqlSlowQuery(sql)).toBeNull();
  });

  it('keeps global exact totals and ranks by cumulative cost, anchored at the slowest occurrence', async () => {
    const native = (sql: string, duration: string) => [
      '# Time: 2026-12-17T10:00:31.123456Z', '# User@Host: app[app] @ localhost [::1]  Id: 42',
      '# Query_time: ' + duration + ' Lock_time: 0.000002 Rows_sent: 2 Rows_examined: 4242',
      'SET timestamp=1797501630;', sql,
    ].join('\n');
    const file = new File([
      native("SELECT id FROM events WHERE x = 'sensitive';", '0.800000'), '\n',
      native("select id FROM events where x = 'other';", '0.900000'), '\n',
      native('SELECT id FROM users;', '1.500000'), '\n',
      native('# administrator command: Quit;', '30.000000'),
    ], 'slow.log');
    const result = await processLogFile(file, { maxStoredEntries: 0 });
    expect(result.entries).toEqual([]);
    expect(result.mysqlSlowQueryDashboard).toMatchObject({
      statements: 3, totalUs: '3200000', totalLockUs: '6', rowsExamined: '12726',
      maxUs: 1500000, maxLineNumber: 11, groupedStatements: 3, overflowStatements: 0,
      ranking: [{ count: 2, totalUs: '1700000', maxUs: 900000, lineNumber: 6 }, { count: 1, totalUs: '1500000', lineNumber: 11 }],
    });
    expect(JSON.stringify(result.mysqlSlowQueryDashboard)).not.toContain('sensitive');
  });

  it('keeps totals beyond JS safe integer as strings and caps groups without dropping known repeats', () => {
    const summary = new MysqlSlowQueryDashboardAggregator();
    const entry = (message: string, lineNumber: number, database: string | null = null, sqlPreviewTruncated = false): LogEntry => ({
      lineNumber, format: 'mysql-slow-query', timestamp: null, level: 'SLOW', message, raw: message,
      metadata: { statementKind: 'sql', queryTimeUs: Number.MAX_SAFE_INTEGER, lockTimeUs: 0, rowsExamined: 1, database, sqlPreviewTruncated },
    });
    const first = entry('SELECT a FROM Events WHERE id = 1;', 1, 'db1');
    summary.add(first);
    summary.add(entry(first.message, 2, 'db2'));
    for (let i = 3; i <= 1002; i++) summary.add(entry('SELECT field_' + i + ';', i));
    summary.add(entry(first.message, 1003, 'db1'));
    summary.add(entry('SELECT partial;', 1004, null, true));
    const result = summary.result();
    expect(result).toMatchObject({
      statements: 1004, groups: 1000, groupLimit: 1000, groupedStatements: 1001,
      overflowStatements: 2, ungroupableStatements: 1,
    });
    expect(result.totalUs).toBe((BigInt(Number.MAX_SAFE_INTEGER) * 1004n).toString());
    expect(result.ranking).toHaveLength(25);
    expect(result.ranking[0]).toMatchObject({ database: 'db1', count: 2, lineNumber: 1 });
    expect(result.ranking[1]).toMatchObject({ database: 'db2', count: 1, lineNumber: 2 });
  });
});

it('accounts for exact boundary durations, positive locks and rows, including empty input', () => {
  const agg = new MysqlSlowQueryDashboardAggregator();
  expect(agg.result()).toMatchObject({ statements: 0, lockStatements: 0, scanningStatements: 0,
    durationBands: { under1: 0, '1to5': 0, '5to15': 0, over15: 0 }, scanRanking: [] });
  const entry = (message: string, queryTimeUs: number, rowsExamined: number, lockTimeUs: number, statementKind = 'sql'): LogEntry => ({
    message, raw: message, lineNumber: 1, timestamp: null, format: 'mysql-slow-query', level: 'SLOW',
    metadata: { statementKind, queryTimeUs, rowsExamined, lockTimeUs },
  });
  agg.add(entry('SELECT a;', 999_999, 0, 0));
  agg.add(entry('SELECT b;', 1_000_000, 1, 2));
  agg.add(entry('SELECT c;', 5_000_000, 50, 0));
  agg.add(entry('SELECT d;', 15_000_000, 3, 10));
  agg.add(entry('QUIT;', 24_000_000, 200, 1, 'administrator-command'));
  expect(agg.result()).toMatchObject({ statements: 4, lockStatements: 2, scanningStatements: 3,
    durationBands: { under1: 1, '1to5': 1, '5to15': 1, over15: 1 },
    scanRanking: [{ fingerprint: 'SELECT c', rowsExamined: '50' }, { fingerprint: 'SELECT d' }, { fingerprint: 'SELECT b' }, { fingerprint: 'SELECT a' }],
  });
});