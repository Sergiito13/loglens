import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { POSTGRESQL_ERROR_FILTER } from '../../editor/adapters/postgresqlJson.adapter';
import { scanMatches } from '../../editor/relatedIndex';
import { parsePostgresqlJsonLine } from '../parsers/postgresqlJson.parser';
import { processLogFile } from '../processing/processLogFile';
import { PostgresqlDashboardAggregator } from './postgresqlDashboardSummary';

const row = (fields: Record<string, unknown> = {}) => JSON.stringify({
  timestamp: '2026-12-13 16:00:00.001 UTC',
  session_id: '693f0000.1a', line_num: 1, error_severity: 'ERROR', state_code: '23505',
  message: 'failure', dbname: 'orders', ...fields,
});

describe('PostgreSQL dashboard aggregation', () => {
  it('counts the entire file without a preview and links rankings to the same original events', async () => {
    const file = new File([[
      row(),
      row({ error_severity: 'FATAL', timestamp: '2026-12-13 16:00:01.001 UTC' }),
      row({ error_severity: 'PANIC', dbname: 'inventory', state_code: '53100', timestamp: '2026-12-13 17:00:00.001 CEST' }),
      row({ error_severity: 'WARNING', timestamp: '2026-12-13 16:00:02.001 UTC' }),
      row({ error_severity: 'WARNING', timestamp: '2026-12-13 17:00:01.001 CST' }),
      row({ error_severity: 'LOG', message: 'checkpoint' }),
      'invalid',
    ].join('\n')], 'postgresql.json');
    const result = await processLogFile(file, { maxStoredEntries: 0, chunkSizeBytes: 47 });
    expect(result.entries).toEqual([]);
    expect(result.invalidLines).toBe(1);
    expect(result.postgresqlDashboard).toMatchObject({
      errors: 3, warnings: 2, timedStatements: 0, slowest: [],
      databases: { groups: [{ name: 'orders', count: 2 }, { name: 'inventory', count: 1 }] },
      sqlStates: { groups: [{ name: '23505', count: 2 }, { name: '53100', count: 1 }] },
      trends: [
        { clock: 'utc', buckets: [{ errors: 1, warnings: 0 }, { errors: 1, warnings: 0 }, { errors: 0, warnings: 1 }] },
        { clock: 'local:CEST', buckets: [{ errors: 1, warnings: 0 }] },
        { clock: 'local:CST', buckets: [{ errors: 0, warnings: 1 }] },
      ],
    });
    const adapter = getEditorAdapter(result.format);
    const query = { problem: null, text: '' };
    expect(await scanMatches(file, { ...query, filters: { level: POSTGRESQL_ERROR_FILTER, sqlState: '23505' } }, adapter)).toEqual([1, 2]);
    expect(await scanMatches(file, { ...query, filters: { level: POSTGRESQL_ERROR_FILTER, database: 'inventory' } }, adapter)).toEqual([3]);
  });

  it('ranks measured statements and executions without treating parse, bind or orphan durations as queries', async () => {
    const info = (message: string) => row({ error_severity: 'LOG', state_code: undefined, message });
    const file = new Blob([[
      info('duration: 13.125 ms  statement: SELECT 1;\n-- demo'),
      info('duration: 2450.200 ms  execute <unnamed>: SELECT * FROM orders'),
      info('duration: 3500.100 ms  parse <unnamed>: SELECT 1'),
      info('duration: 4500.100 ms  bind <unnamed>: SELECT 1'),
      info('duration: 5500.100 ms'),
      row({ message: 'duration: 9999.100 ms  statement: SELECT wrong_level' }),
      info('duration: 13.125 ms  statement: SELECT 2'),
    ].join('\n')]);
    const result = await processLogFile(file, { maxStoredEntries: 1 });
    expect(result.postgresqlDashboard?.timedStatements).toBe(3);
    expect(result.postgresqlDashboard?.slowest).toEqual([
      { line: 2, durationMs: 2450.2, database: 'orders', excerpt: 'SELECT * FROM orders' },
      { line: 1, durationMs: 13.125, database: 'orders', excerpt: 'SELECT 1; -- demo' },
      { line: 7, durationMs: 13.125, database: 'orders', excerpt: 'SELECT 2' },
    ]);
  });

  it('bounds time buckets, unknown zones and rank cardinality without dropping full-file totals', () => {
    const aggregator = new PostgresqlDashboardAggregator();
    for (let i = 0; i < 520; i++) {
      const hour = String(i % 24).padStart(2, '0');
      aggregator.add(parsePostgresqlJsonLine(row({
        dbname: 'db-' + i, timestamp: '2026-12-13 ' + hour + ':00:00.001 UTC',
      }), i + 1)!);
    }
    for (const zone of ['CET', 'WEST', 'EST', 'PST', 'CST']) {
      aggregator.add(parsePostgresqlJsonLine(row({ dbname: 'db-0', timestamp: '2026-12-13 16:00:00.001 ' + zone }), 521)!);
    }
    const result = aggregator.result();
    expect(result.errors).toBe(525);
    expect(result.databases).toMatchObject({ omittedEvents: 8, groups: [{ name: 'db-0', count: 6 }, ...result.databases.groups.slice(1)] });
    expect(result.databases.groups).toHaveLength(10);
    expect(result.trends).toHaveLength(5);
    expect(result.trends[0].buckets.length).toBeLessThanOrEqual(64);
    expect(result.trends[0].buckets.reduce((sum, item) => sum + item.errors, 0)).toBe(520);
    expect(result.omittedTrendEvents).toBe(1);
  });
});
