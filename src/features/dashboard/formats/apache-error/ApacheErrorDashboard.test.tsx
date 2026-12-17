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
