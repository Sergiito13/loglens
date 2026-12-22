import { expect, it } from 'vitest';
import { getEditorAdapter } from '../core/editor/adapters/registry';
import { scanMatches } from '../core/editor/relatedIndex';
import { processLogFile } from '../core/logs/processing/processLogFile';

it('counts and indexes 50,000 synthetic events with bounded previews and rankings', async () => {
  const count = 50_000;
  const rows = Array.from({ length: count }, (_, i) =>
    '<' + (i % 2 ? 131 : 134) + '>1 2026-12-22T13:34:56Z host-' + i + ' app-' + i + ' 42 EVT - synthetic event');
  const file = new File([rows.join('\n')], 'syslog');
  const result = await processLogFile(file);
  expect(result).toMatchObject({
    parsedLines: count, invalidLines: 0, truncatedEntries: true,
    syslog: { events: count, errors: count / 2, hostCount: 500, untrackedHostEvents: count - 500,
      untrackedAppEvents: count - 500, unknownPriority: 0, undated: 0 },
    temporal: { totalDated: count },
  });
  expect(result.entries).toHaveLength(25);
  expect(result.syslog?.hosts).toHaveLength(12);
  expect(result.syslog?.apps).toHaveLength(12);
  const hits = await scanMatches(file, { text: '', problem: null, filters: { host: 'host-49999' } }, getEditorAdapter('syslog'));
  expect(hits).toEqual([count]);
}, 20_000);
