import { describe, expect, it } from 'vitest';

import { processLogFile } from '../processing/processLogFile';
import { parseMysqlErrorLine } from '../parsers/mysqlError.parser';
import { MysqlErrorDashboardAggregator } from './mysqlErrorDashboardSummary';

const row = (level: string, code: string, subsystem: string, message: string, time = '2026-12-13T20:50:18.390807Z') =>
  time + ' 1 [' + level + '] [' + code + '] [' + subsystem + '] ' + message;

describe('MySQL dashboard summary', () => {
  it('counts beyond the preview, preserves late physical lines and combines explicit offsets in UTC', async () => {
    const source = [
      row('Note', 'MY-013576', 'InnoDB', 'initialized'),
      '',
      row('Warning', 'MY-010068', 'Server', 'self signed'),
      'invalid',
      row('Error', 'MY-010119', 'Server', 'aborting', '2026-12-13T21:50:18.390807+01:00'),
      row('Error', 'MY-010119', 'server', 'a'.repeat(200)),
    ].join('\r\n');
    const result = await processLogFile(new File([source], 'mysql.err'), { maxStoredEntries: 1, chunkSizeBytes: 11 });
    expect(result.entries).toHaveLength(1);
    expect(result).toMatchObject({ parsedLines: 4, invalidLines: 1, temporal: undefined });
    expect(result.mysqlErrorDashboard).toEqual({
      errors: 2, warnings: 1, systems:0, notes:1,
      subsystemIncidents:[{name:'Server',errors:2,warnings:1,firstLine:3}],
      threads:[{name:'1',errors:2,warnings:1,firstLine:3}],
      diagnostics:[
        {level:'Error',code:'MY-010119',subsystem:'Server',count:2,line:5,message:'aborting'},
        {level:'Warning',code:'MY-010068',subsystem:'Server',count:1,line:3,message:'self signed'},
      ],
      omittedIncidentGroups:0,omittedThreadGroups:0,omittedDiagnostics:0,recentSystems:[],
      codes: { groups: [{ name: 'MY-010119', count: 2 }], omittedEvents: 0 },
      subsystems: { groups: [{ name: 'Server', count: 2 }], omittedEvents: 0 },
      trend: { clock: 'utc', stepMs: 1000, buckets: [{ time: Date.parse('2026-12-13T20:50:18Z'), errors: 2, warnings: 1 }] },
      recentErrors: [
        { line: 6, code: 'MY-010119', subsystem: 'server', message: 'a'.repeat(144) + '…' },
        { line: 5, code: 'MY-010119', subsystem: 'Server', message: 'aborting' },
      ],
    });
  });

  it('handles a normal startup with no errors or warnings', async () => {
    const source = row('System', 'MY-013576', 'InnoDB', 'initialized');
    const result = await processLogFile(new File([source], 'mysql.err'));
    expect(result.mysqlErrorDashboard).toMatchObject({
      errors: 0, warnings: 0, trend: null, recentErrors: [], codes: { groups: [], omittedEvents: 0 },
    });
  });

  it('bounds ranks, excerpts and chart bins while retaining exact totals', () => {
    const aggregator = new MysqlErrorDashboardAggregator();
    for (let i = 1; i <= 520; i++) {
      const hour = String(i % 24).padStart(2, '0');
      const code = 'MY-' + String(i).padStart(6, '0');
      const entry = parseMysqlErrorLine(row('Error', code, 'Component' + i, 'event', '2026-12-13T' + hour + ':00:00.000000Z'), i);
      if (!entry) throw new Error('Invalid test row');
      aggregator.add(entry);
    }
    const result = aggregator.result();
    expect(result.errors).toBe(520);
    expect(result.codes.omittedEvents).toBe(8);
    expect(result.subsystems.omittedEvents).toBe(8);
    expect(result.codes.groups).toHaveLength(10);
    expect(result.recentErrors.map(({ line }) => line)).toEqual([520, 519, 518, 517, 516, 515]);
    expect(result.trend?.buckets.length).toBeLessThanOrEqual(64);
    expect(result.trend?.buckets.reduce((sum, bucket) => sum + bucket.errors, 0)).toBe(520);
  });
});
