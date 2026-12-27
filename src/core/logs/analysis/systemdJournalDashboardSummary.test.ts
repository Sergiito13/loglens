import { describe, expect, it } from 'vitest';
import { parseSystemdJournalJsonLine } from '../parsers/systemdJournalJson.parser';
import { processLogFile } from '../processing/processLogFile';
import { SystemdJournalDashboardAggregator } from './systemdJournalDashboardSummary';

const bootA = '29ff28dbaa864c38afa6bf7d4f4ceef7';
const bootB = 'b'.repeat(32);
const baseTime = 1_797_336_000_123_456n;
const row = (fields: Record<string, unknown> = {}) => JSON.stringify({
  __REALTIME_TIMESTAMP: String(baseTime),
  __CURSOR: 's=a;i=123',
  _BOOT_ID: bootA,
  _SYSTEMD_UNIT: 'backup.service',
  PRIORITY: '6',
  MESSAGE: 'Copia terminada',
  ...fields,
});

describe('systemd Journal dashboard', () => {
  it('counts the whole file, not just the retained preview, and keeps drill-down coordinates', async () => {
    const old = row({ PRIORITY: '0', MESSAGE: 'fallo antiguo' });
    const recent = row({ PRIORITY: '3', MESSAGE: 'fallo reciente', _BOOT_ID: bootB,
      _SYSTEMD_UNIT: 'network.service', __REALTIME_TIMESTAMP: String(baseTime + 7_000_000n) });
    const warning = row({ PRIORITY: '4', _BOOT_ID: bootB, _SYSTEMD_UNIT: undefined, SYSLOG_IDENTIFIER: 'network.service' });
    const unknown = row({ PRIORITY: undefined, _SYSTEMD_UNIT: undefined, MESSAGE: null });
    const tail = row({ PRIORITY: '2', _BOOT_ID: bootA.toUpperCase(), MESSAGE: 'fallo tardío en el archivo' });
    const file = new File([(row() + '\r\n').repeat(30), [old, '{bad}', recent, warning, unknown, tail].join('\r\n')], 'journal.jsonl');
    const result = await processLogFile(file, { maxStoredEntries: 1, chunkSizeBytes: 47 });
    expect(result.parsedLines).toBe(35);
    expect(result.invalidLines).toBe(1);
    expect(result.entries).toHaveLength(1);
    const summary = result.systemdJournalDashboard;
    expect(summary).toMatchObject({
      errors: 3, warnings: 1, unknown: 1,
      services: { ungroupedEvents: 1, omittedEvents: 0, groups: [
        { key: 'backup.service', events: 32, errors: 2, warnings: 0 },
        { key: 'network.service', events: 2, errors: 1, warnings: 1 },
      ] },
      boots: { ungroupedEvents: 0, groups: [
        { key: bootA, events: 33, errors: 2, warnings: 0 },
        { key: bootB, events: 2, errors: 1, warnings: 1 },
      ] },
      recentErrors: [{ line: 33 }, { line: 36 }, { line: 31 }],
      trend: { clock: 'utc' },
    });
    expect(summary?.trend?.buckets.reduce((n, bucket) => n + bucket.errors + bucket.warnings, 0)).toBe(4);
  });

  it('bounds displayed groups, recent messages and time buckets without affecting totals', () => {
    const aggregate = new SystemdJournalDashboardAggregator();
    for (let i = 0; i < 520; i++) {
      const item = row({ PRIORITY: '3', _SYSTEMD_UNIT: 'demo-' + i + '.service',
        _BOOT_ID: i.toString(16).padStart(32, '0'), MESSAGE: 'x'.repeat(300),
        __REALTIME_TIMESTAMP: String(baseTime + BigInt(i) * 86_400_000_000n) });
      aggregate.add(parseSystemdJournalJsonLine(item, i + 1)!);
    }
    const result = aggregate.result();
    expect(result).toMatchObject({ errors: 520, warnings: 0,
      services: { omittedEvents: 8 }, boots: { omittedEvents: 8 } });
    expect(result.services.groups).toHaveLength(10);
    expect(result.boots.groups).toHaveLength(10);
    expect(result.recentErrors.map(({ line }) => line)).toEqual([520, 519, 518, 517, 516, 515]);
    expect(result.recentErrors[0].message).toHaveLength(145);
    expect(result.trend!.buckets.length).toBeLessThanOrEqual(64);
    expect(result.trend?.buckets.reduce((n, bucket) => n + bucket.errors, 0)).toBe(520);
  });

  it('does not invent a timeline when the file contains only informational messages', () => {
    const aggregate = new SystemdJournalDashboardAggregator();
    aggregate.add(parseSystemdJournalJsonLine(row(), 1)!);
    expect(aggregate.result()).toMatchObject({ errors: 0, warnings: 0, trend: null,
      recentErrors: [], services: { groups: [{ key: 'backup.service', events: 1 }] } });
  });

  it('does not attach a systemd summary to ASP.NET JSON Console', async () => {
    const file = new File(['{"LogLevel":"Warning","Category":"App","EventId":1,"Message":"message"}'], 'app.jsonl');
    const result = await processLogFile(file);
    expect(result.format).toBe('aspnet-core-json');
    expect(result.systemdJournalDashboard).toBeUndefined();
  });
});

it('counts priorities and hosts without inferring severity or inventing restarts', () => {
  const a = new SystemdJournalDashboardAggregator();
  expect(a.result()).toMatchObject({errors:0,warnings:0,hosts:{groups:[]},trend:null});
  a.add(parseSystemdJournalJsonLine(row({_HOSTNAME:'NODE-A',PRIORITY:'0'}),1)!);
  a.add(parseSystemdJournalJsonLine(row({_HOSTNAME:'node-a',PRIORITY:'4'}),2)!);
  a.add(parseSystemdJournalJsonLine(row({_HOSTNAME:'node-b',PRIORITY:undefined,MESSAGE:'error'}),3)!);
  expect(parseSystemdJournalJsonLine('{bad}',4)).toBeNull();
  expect(a.result()).toMatchObject({errors:1,warnings:1,unknown:1,
    priorities:{emerg:1,warn:1,unknown:1},hosts:{groups:[{key:'node-a',events:2,errors:1,warnings:1},{key:'node-b',events:1,errors:0,warnings:0}]}});
});