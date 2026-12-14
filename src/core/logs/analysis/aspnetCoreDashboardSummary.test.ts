import { describe, expect, it } from 'vitest';
import { aspnetCoreJsonEditorAdapter, ASPNET_CORE_ERROR_FILTER } from '../../editor/adapters/aspnetCoreJson.adapter';
import { parseAspnetCoreJsonLine } from '../parsers/aspnetCoreJson.parser';
import { processLogFile } from '../processing/processLogFile';
import { AspnetCoreDashboardAggregator } from './aspnetCoreDashboardSummary';

function event(LogLevel: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ EventId: 0, Category: 'Demo.Api', LogLevel, Message: 'A synthetic event', ...extra });
}

describe('ASP.NET Core dashboard', () => {
  it('counts errors and exceptions across the whole file, not just the preview', async () => {
    const rows = [
      ...Array.from({ length: 31 }, () => event('Information')),
      event('Warning', { Timestamp: '2026-12-14T11:00:00+01:00' }),
      event('Critical', { Category: 'demo.api', EventId: -7, Timestamp: '2026-12-14T10:00:00Z' }),
      '{not-json}',
      event('Error', { Exception: 'Demo.Exception\n at Test()', Message: null }),
      event('Debug', { Exception: 'Debug exception' }),
    ];
    const result = await processLogFile(new File(['\uFEFF', rows.join('\r\n')], 'native.jsonl'), { chunkSizeBytes: 47 });
    expect(result.parsedLines).toBe(35);
    expect(result.invalidLines).toBe(1);
    expect(result.entries).toHaveLength(25);
    const summary = result.aspnetCoreDashboard!;
    expect(summary).toMatchObject({
      errors: 2, warnings: 1, exceptions: 2, withoutComparableDate: 1,
      categories: { groups: [{ name: 'Demo.Api', count: 1 }, { name: 'demo.api', count: 1 }] },
      eventIds: { groups: [{ name: '-7', count: 1 }, { name: '0', count: 1 }] },
      recentErrors: [{ line: 35, message: 'Demo.Exception' }, { line: 33, level: 'Critical' }],
      trend: { clock: 'utc', buckets: [{ time: Date.parse('2026-12-14T10:00:00Z'), errors: 1, warnings: 1 }] },
    });
    const parsed = rows.map((row, i) => parseAspnetCoreJsonLine(row, i + 1)).filter((row) => row !== null);
    const filters = aspnetCoreJsonEditorAdapter.filters;
    for (const [field, groups] of [['category', summary.categories.groups], ['eventId', summary.eventIds.groups]] as const) {
      for (const group of groups) {
        expect(parsed.filter((row) => filters.find((filter) => filter.id === 'level')!.matches(row, ASPNET_CORE_ERROR_FILTER)
          && filters.find((filter) => filter.id === field)!.matches(row, group.name))).toHaveLength(group.count);
      }
    }
  });

  it('does not guess UTC from local, absent or unsupported dates', () => {
    const aggregation = new AspnetCoreDashboardAggregator();
    for (const Timestamp of ['2026-12-14T10:00:00', undefined, '14/12/2026']) {
      aggregation.add(parseAspnetCoreJsonLine(event('Error', { Timestamp }), 1)!);
    }
    expect(aggregation.result()).toMatchObject({ errors: 3, withoutComparableDate: 3, trend: null });
    expect(new AspnetCoreDashboardAggregator().result()).toMatchObject({ errors: 0, trend: null, recentErrors: [] });
  });

  it('caps unique ranking keys and recent previews without losing totals', () => {
    const aggregation = new AspnetCoreDashboardAggregator();
    for (let n = 0; n < 520; n++) {
      aggregation.add(parseAspnetCoreJsonLine(event('Error', { Category: 'Category.' + n, EventId: n, Message: 'x'.repeat(1000) }), n + 1)!);
    }
    const result = aggregation.result();
    expect(result.errors).toBe(520);
    expect(result.categories.groups).toHaveLength(10);
    expect(result.categories.omittedEvents).toBe(8);
    expect(result.eventIds.omittedEvents).toBe(8);
    expect(result.recentErrors.map((error) => error.line)).toEqual([520, 519, 518, 517, 516, 515]);
    expect(result.recentErrors[0].message).toHaveLength(145);
  });
});
