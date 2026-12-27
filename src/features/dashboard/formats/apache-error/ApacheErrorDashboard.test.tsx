import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';

it('ranks Apache errors separately from warnings and opens events in original order', async () => {
  const file = new File([
    '[Thu Dec 17 10:11:12.123456 2026] [authz_core:error] [pid 42] AH01630: denied\n',
    '[Thu Dec 17 10:11:12.123456 2026] [authz_core:warn] [pid 42] AH09999: warning\n',
    '[Thu Dec 17 10:11:12.123456 2026] [proxy_fcgi:crit] [pid 42] downstream error',
  ], 'error.log');
  const result = await processLogFile(file);
  expect(result.apacheErrorDashboard).toMatchObject({
    failures: 2, warnings: 1,
    codes: { groups: [{ name: 'AH01630', count: 1 }] },
    modules: { groups: [{ name: 'authz_core', count: 1 }, { name: 'proxy_fcgi', count: 1 }] },
    recent: [{ line: 3, level: 'crit', code: null }, { line: 1, code: 'AH01630' }],
  });
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={vi.fn()} />);
  expect(html).toContain('Errores por código AH');
  expect(html).toContain('Abrir error en línea 3');
  expect(html).not.toContain('AH09999');
});

it('bounds high-cardinality rankings and does not change totals', async () => {
  const file = new Blob([Array.from({ length: 1_003 }, (_, i) =>
    '[Thu Dec 17 10:11:12.123456 2026] [mod_' + i + ':error] [pid 42] AH' + String(i).padStart(5, '0') + ': test').join('\n')]);
  const result = await processLogFile(file);
  expect(result.apacheErrorDashboard).toMatchObject({
    failures: 1003, modules: { omittedEvents: 3 }, codes: { omittedEvents: 3 },
  });
  expect(result.apacheErrorDashboard?.recent.map(({ line }) => line)).toEqual([1003, 1002, 1001, 1000, 999, 998, 997, 996, 995, 994]);
});

it('uses native critical levels, local server hours and exact editor selections', async () => {
  const { getEditorAdapter } = await import('../../../../core/editor/adapters/registry');
  const { scanMatches } = await import('../../../../core/editor/relatedIndex');
  const file = new File([
    '[Sun Dec 27 09:00:00 2026] [proxy_fcgi:crit] [pid 42] AH01079: backend unavailable\n',
    '[Sun Dec 27 09:01:00 2026] [PROXY_FCGI:error] [pid 42] AH01079: backend unavailable\n',
    '[Sun Dec 27 09:02:00 2026] [proxy_fcgi:warn] [pid 42] warning\n',
    '[Sun Dec 27 17:00:00 2026] [core:alert] [pid 42] AH00126: bad request\n',
    'not interpretable\n',
  ], 'error.log');
  const result = await processLogFile(file);
  const summary = result.apacheErrorDashboard!;
  expect(summary.critical).toBe(2);
  expect(summary.failures).toBe(3);
  expect(summary.failureHours[9]).toBe(2);
  expect(summary.failureHours[17]).toBe(1);
  expect(summary.modules.groups[0]).toEqual({ name: 'proxy_fcgi', count: 2 });
  expect(result.invalidLines).toBe(1);
  const adapter = getEditorAdapter('apache-error');
  const match = (filters: Record<string, string>) => scanMatches(file, { problem: null, text: '', filters }, adapter);
  expect(await match({ severity: 'critical' })).toEqual([1, 4]);
  expect(await match({ severity: 'failure', serverHour: '9' })).toEqual([1, 2]);
  expect(await match({ severity: 'failure', module: 'proxy_fcgi' })).toEqual([1, 2]);
  expect(await match({ severity: 'recognized' })).toEqual([1, 2, 3, 4]);
});

it('keeps empty and warning-only summaries honest', async () => {
  const { ApacheErrorDashboardAggregator } = await import('../../../../core/logs/analysis/apacheErrorDashboardSummary');
  const { parseApacheErrorLine } = await import('../../../../core/logs/parsers/apacheError.parser');
  const aggregator = new ApacheErrorDashboardAggregator();
  expect(aggregator.result()).toMatchObject({ failures: 0, critical: 0, warnings: 0, levels: {}, failureHours: Array(24).fill(0) });
  aggregator.add(parseApacheErrorLine('[Sun Dec 27 09:02:00 2026] [proxy_fcgi:warn] [pid 42] warning', 1)!);
  expect(aggregator.result()).toMatchObject({ failures: 0, critical: 0, warnings: 1, levels: { warn: 1 }, failureHours: Array(24).fill(0) });
});