import { expect, it } from 'vitest';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { nextcloudLine } from '../core/logs/parsers/fixtures/nextcloudFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';

it('keeps bounded previews and full-file counts across 50,000 synthetic Nextcloud events', async () => {
  const count = 50_000;
  const rows = Array.from({ length: count }, (_, i) => nextcloudLine({
    level: i % 2 ? 3 : 1,
    app: i % 2 ? 'app-' + i : 'files',
    reqId: i === 3 || i === count - 1 ? 'SYNTHETIC-EOL' : 'req-' + i,
    exception: { Exception: 'RuntimeException' },
  }));
  const file = new File([rows.join('\n')], 'nextcloud.log');
  const result = await processLogFile(file);
  expect(result).toMatchObject({
    parsedLines: count, invalidLines: 0, truncatedEntries: true,
    nextcloud: { events: count, warnings: 0, errors: count / 2, affectedApps: 500,
      unlistedAppEvents: count / 2 - 500, omittedExceptions: count / 2 - 12 },
  });
  expect(result.entries).toHaveLength(25);
  expect(result.nextcloud?.groups).toHaveLength(12);
  const hits = await scanMatches(file,
    { problem: null, text: '', filters: { reqId: 'SYNTHETIC-EOL' } }, getEditorAdapter('nextcloud'));
  expect(hits).toEqual([4, count]);
}, 20_000);
